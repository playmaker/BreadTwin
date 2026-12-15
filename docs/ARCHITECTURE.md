# BreadTwin 架构说明（ARCHITECTURE.md）

本文描述 BreadTwin 的代码结构和关键设计决策，供 review 与后续迭代使用。每一节都标注了对应的源码路径；路径失效即文档失效，请在改动时同步更新。决策的来龙去脉见 [DECISIONS.md](./DECISIONS.md)，规则清单见 [RULES.md](./RULES.md)（由脚本生成）。

## 1. 一句话

BreadTwin 是一个纯前端、离线运行的面包板接线编辑器与规则检查器。核心抽象只有两个：**声明式电路文档**（`CircuitDocument`）和**按角色供电的板卡插件**（`BoardPlugin`）。画布、连通分析、规则检查都只读这两样东西，彼此不依赖。

## 2. 分层

```text
┌──────────────────────────────────────────────────────────────┐
│  UI（src/ui）           React + SVG，只做渲染与指针事件      │
│    canvas/              CircuitCanvas → BoardSvg / ComponentSvg / WireSvg │
│    panels/              TopToolbar / LeftSidebar / RightPanel / ShortcutsModal │
│    export/              PNG 导出                              │
├──────────────────────────────────────────────────────────────┤
│  编辑状态（src/state）  纯 reducer，无 React                  │
│    editorReducer.ts     单一 EditorState，所有编辑都走 action │
│    snapping.ts          孔位吸附、元件移动/旋转、占用校验      │
│    storage.ts           localStorage 草稿 / 参考 / 偏好       │
├──────────────────────────────────────────────────────────────┤
│  领域（src/domain）     纯 TypeScript，零 React / DOM        │
│    plugins/             BoardPlugin 契约 + 注册表 + 各板实现  │
│    connectivity/        并查集连通图与电源身份                │
│    rules/               板卡无关的规则引擎 + 板专属规则接口    │
│    components/          元件目录、色环、引脚映射              │
│    schema/              .breadtwin.json 读写与校验            │
└──────────────────────────────────────────────────────────────┘
```

依赖方向严格向下：`ui → state → domain`。`domain` 不 import `state` 或 `ui`（`grep -r "react\|window\|document" src/domain` 为空是 CI 级约束）。

## 3. 领域模型

### 3.1 电路文档 `CircuitDocument`

`src/domain/types.ts`

```ts
interface CircuitDocument {
  schemaVersion: 1;
  layoutId: BoardId;            // 指向某个 BoardPlugin.profile.id
  powerRailSplit?: boolean;     // 独立面包板电源轨是否中间断开（预留）
  selectedCourseId?: CourseId | null;
  components: ComponentInstance[];
  wires: Wire[];
}
```

这是唯一的真值来源。画布渲染它、连通分析读它、规则检查读它、`localStorage` 草稿存它、`.breadtwin.json` 序列化它。撤销/重做就是压栈整个 `CircuitDocument`。

### 3.2 元件 `ComponentInstance`

10 种元件是一个判别联合（`type` 字段区分）：`led | resistor | button | rgb-led | buzzer | photodiode | lm35 | potentiometer | servo | power-supply`。两类形态：

- **面包板元件**（前 8 种）：`pins: Record<pinKey, PinAttachment>`，每个引脚带 `nodeId | null` 与坐标。引脚插在哪个孔由 `nodeId` 决定，坐标只用于画。
- **端子元件**（`servo`、`power-supply`）：`terminals` 是板外接线点，`maxConnections` 决定能接几根线（舵机 1，外接电源 `Infinity`，序列化为 `"unlimited"`）。

所有 ID 都是品牌化字符串（`NodeId`、`ComponentId`、`WireId`…），只在解析边界构造。

### 3.3 端点 `Endpoint`

导线两端是三选一：`{ kind: "board-node", nodeId }` | `{ kind: "terminal", componentId, pinKey }` | `{ kind: "floating", x, y }`。`floating` 表示悬空线头，规则 `G01` 会报出来。

## 4. 板卡插件

### 4.1 契约

`src/domain/plugins/types.ts`

```ts
interface BoardPlugin {
  profile: BoardProfile;                 // 必需
  boardRules?: readonly BoardRule[];     // 板专属规则
  ruleCatalog?: Record<string, RuleCatalogEntry>;  // 规则严重级别与建议文案
  courses?: readonly CourseExperiment[];
  testCircuits?: readonly NamedTestCircuit[];
  legacyLayoutIds?: readonly string[];
}
```

一个目录 = 一块板。`registry.ts` 用 `import.meta.glob("./*/index.ts")` 自动发现，`index.ts` 默认导出即注册，**核心代码不需要改**。

```text
src/domain/plugins/
  types.ts              契约定义
  registry.ts           发现、排序、getBoardProfile / getBoardCheckOptions / listCourses
  nodeLookup.ts         按 id / 丝印找节点（插件可用，不经过 registry，避免循环依赖）
  kitBuilders.ts        kit(board)：与板绑定的元件/导线构造器
  breadboardBuilder.ts  通用面包板孔位生成（行标、电源轨、分段）
  uno-shield-mini/      UNO R3 + DFR0100
  microbit-v2-mbt0009/  micro:bit V2 + MBT0009
```

### 4.2 板卡定义 `BoardProfile`

核心字段：

| 字段 | 作用 |
| --- | --- |
| `id` / `name` / `shortName` | 布局标识、全名、工具栏短名 |
| `logicVoltage` / `auxVoltage` | 逻辑电平、辅助电源电压（UNO 5/5，micro:bit 3.3/5） |
| `controllerName` / `shieldName` / `powerNames` | 规则文案里用的名字（"UNO"、"扩展板"、"5V"…） |
| `nodes: BoardNode[]` | 所有可接线的点 |
| `visual: BoardVisualLayout` | 声明式图元，见 §4.4 |

### 4.3 节点能力：电源角色与信号类型

这是整个架构的支点。每个 `BoardNode.capabilities` 声明：

```ts
type PowerRole = "logic" | "aux" | "gnd";
//  logic：该板的主电源（UNO 5V，micro:bit 3V3）
//  aux： 板上其他电源（UNO 3.3V/VIN，micro:bit 5V）
//  gnd：  地
type SignalKind = "gpio" | "analog" | "pwm" | "usb-serial" | "shared-display" | "shared-button" | "reserved" | "nfc";
signals?: readonly SignalKind[];
```

规则引擎只问"这是不是主电源""这是不是辅助电源"，**不认电压数字**。因此同一套 LED、按钮、舵机规则在 5V 板和 3.3V 板上都成立。UNO 的 `3.3V` 是 `aux`（课程未用，G07 提醒），micro:bit 的 `3V3` 是 `logic`（正常电源，M12 不提醒）。

同一丝印的多个孔共用 `railGroupId`，连通分析按它合并。

### 4.4 视觉 `BoardVisualLayout`

`primitives: VisualPrimitive[]` 是一组声明式图元：`rect | circle | text | led-matrix`。`BoardSvg.tsx` 用一个 `Primitive` 组件统一渲染，**没有任何板名专用分支**（`if uno` / `if microbit` 为零）。面包板主体、凹槽、列号/行标由 `breadboard` 字段驱动，行标从节点的 `breadboardPos.rowLabel` 取（UNO 显示"上1–5/下1–5"，micro:bit 显示"a–j"）。

## 5. 连通分析

`src/domain/connectivity/analyze.ts` → `analyzeConnectivity(board, circuit): ConnectivityGraph`

并查集合并四类关系：

1. 同 `railGroupId` 的节点（面包板半排、5V/GND 汇流排、电源轨段）。
2. 导线两端（非 `floating`）。
3. 插入孔位的元件引脚。
4. 四脚按钮同侧两脚（`a1–a2`、`b1–b2`）。

产出的图包含：`nets`（每个网络的节点/引脚/导线/电源身份）、`netByNode` / `netByPin` / `netByTerminal` 索引、`nodeOccupancy` / `terminalOccupancy`（占孔计数，供 G08）、`redundantWireIds`（去掉这根线仍连通，供 G03）、`resistorEdges`（电阻桥接的网对）、`buttonSwitches`（按钮两侧网络，供 B01/B03）。

电源身份 `PowerIdentity` 是判别联合：

- `{ kind: "board-power", role, name, voltage }` —— 来自节点能力，`name` 取丝印。
- `{ kind: "signal", silkscreen, pinNumber, signals }` —— 来自节点能力。
- `{ kind: "ext-pos" | "ext-neg", componentId, supplyType }` —— 来自外接电源端子。

`traceThroughResistors(graph, netId)` 返回跨电阻可达的路径（含总阻值与经过的电阻 id），LED 限流、按钮下拉、分压电阻都靠它。

## 6. 规则引擎

`src/domain/rules/checkCircuit.ts` → `analyzeAndCheck(board, circuit, options)`

```ts
interface CheckOptions {
  course?: CourseRuleContext;                   // 课程脚号期望（L06/R04/S09/C01 用）
  boardRules?: readonly BoardRule[];            // 插件提供的板专属规则
  ruleCatalog?: Record<string, RuleCatalogEntry>;  // 插件提供的文案
}
```

调用方一律用 `getBoardCheckOptions(layoutId)` 拿到后两个字段，不要手动拼，否则板专属规则会静默不执行（这是踩过的坑，见 DECISIONS.md ADR-006）。

执行顺序：核心通用规则 → 核心元件规则（LED/RGB、按钮、蜂鸣器、光敏、LM35、电位器、舵机/外接电源）→ 插件 `boardRules` 逐条执行 → 按严重级别排序。

`PowerView`（`powerView.ts`）是给规则用的角色视图：`isLogic / isAux / isBoardGnd / isGround / isAnyPower / isSignal / boardPower(ids, role) / signalsOf(ids, kind)` 以及 `text`（文案里用的名字）。规则只通过它判断身份。

### 6.1 板专属规则 `BoardRule`

```ts
type BoardRule = (ctx: BoardRuleContext, { add }) => void;
// ctx: { board, circuit, graph, nodeMap, power, course }
// add(ruleId, message, { severity?, suggestion?, componentIds?, wireIds?, nodeIds? })
```

核心与插件的分工原则：**凡是只看"电源角色 + 连通关系"就能判的，写进核心；凡是依赖该板具体引脚含义的，写进插件。** 目前插件规则：

- UNO：`G07`（接了 aux 电源提醒）、`U01`（串口脚 D0/D1）、`U02`（PWM 课程接到非 PWM 脚）、`S02` 重标（aux 上的舵机红线）。
- micro:bit：`M01–M11`（3V3 短路、5V 接 3V3/P 脚、5V 供电元件输出接 P 脚、点阵/按钮共用脚、P12、P8/P9）、`S02` 重标（logic 上的舵机红线）。

`S01/S02` 是一个值得注意的例子：核心对"舵机红线接了板上电源"统一报 `S01`，但需求里 UNO 的 `S02=VIN`、micro:bit 的 `S02=3V3`，含义随板变，所以由插件重标。详见 RULES.md 里 S01/S02 两行。

## 7. 编辑状态机

`src/state/editorReducer.ts` —— `editorReducer(state, action)`，`EditorState` 唯一。

关键约束：

- **所有修改都经 `pushCircuit`**：压入 `past`、清空 `future`，上限 `MAX_UNDO_HISTORY = 100`。
- **占孔校验在 reducer 里**，不在 UI：`PLACE_COMPONENT` / `COMMIT_COMPONENT_MOVE` / `MOVE_BENDABLE_PIN` / `ROTATE_SELECTED` / `ADD_WIRE` / `MOVE_WIRE_ENDPOINT` 都先算目标孔是否已占用，占用则返回 toast 而不改电路。
- **删除策略**：删面包板元件不动导线（导线插在孔里，孔还在）；删端子元件时挂在端子上的导线端点变成 `floating`（触发 G01），可撤销。
- **布局切换**：`REQUEST_SWITCH_LAYOUT` 空画布直接切，有内容则进入 `pendingLayoutSwitch`；`CONFIRM_SWITCH_LAYOUT` 清空并换 `layoutId`（可撤销）；`CANCEL_SWITCH_LAYOUT` 放弃。

`src/state/snapping.ts` 是几何层：`findSnapTarget`（`SNAP_RADIUS = 16`）、`translateComponent` / `rotateComponent90`（刚体整组吸附）、`moveBendablePin`（软脚单脚弯折，上限 `MAX_BENDABLE_SPAN`）、`validateComponentPlacement`、`checkEndpointOccupancyError`。

## 8. 画布与指针模型

`src/ui/canvas/CircuitCanvas.tsx` 用 SVG，viewBox 来自 `board.viewport`（UNO 1120×680，micro:bit 1320×720）。

指针交互用一个 `DragSession` 判别联合表达：`pan | move-component | bend-pin | draw-wire | move-wire-end | move-wire-cp`。按下时建立会话，移动时更新 `currentWorld`，抬起时 dispatch 一次 reducer action。

三条经过实测定下的规则：

1. **接线模式下元件与导线 `pointerEvents="none"`**，被任何图形盖住的空孔都能直接点中起线；板外端子仍可点。
2. **选择模式下空孔优先于元件本体**：按下元件时若 8.5px 内有未占用的孔，按孔处理（接线或高亮）；按住 Shift 才选中元件。
3. **导线端点有 12px 透明抓取热区**，按住即可一步拖动改孔，不需要先选中。

## 9. 工程文件

`src/domain/schema/projectSchema.ts` —— `serializeProject` / `parseProjectJson`。

- 格式 `.breadtwin.json`，`schemaVersion: 1`，边界做严格校验并返回中文错误。
- `maxConnections: Infinity` 序列化为 `"unlimited"`。
- **缺 `layoutId` 的旧文件按默认板（第一个插件，UNO）打开**，不报错（需求 6.3）。
- `layoutId` 查不到对应插件时报"未识别的电路板布局类型"。

## 10. 本地存储

`src/state/storage.ts`，三个 key：

| key | 内容 |
| --- | --- |
| `breadtwin.draft.v1` | 当前电路草稿，每次 `circuit` 变化自动写 |
| `breadtwin.customRef.v1` | "我的参考电路" |
| `breadtwin.prefs.v1` | 行列号 / 全部网络 / 自动检查 三个开关 |

全部包在 try/catch 里，隐私模式或配额满时静默。

## 11. 测试与验证

| 层 | 命令 | 覆盖 |
| --- | --- | --- |
| 单元 | `make test` | 4 个文件 69 个用例：TC01–TC22（UNO）、TM01–TM20（micro:bit 含布局切换）、连通引擎、reducer 状态机 |
| 类型 | `make typecheck` | `tsc --noEmit`，`strict` + `noUncheckedIndexedAccess` |
| 端到端 | `make verify` | ego-browser 驱动真实 `dist/`，4 条配方，证据在 `artifacts/<run-id>/` |
| 全部 | `make check` | typecheck + test + build |

端到端的配方与选择器见 `.pi/skills/verify-breadtwin/`。

## 12. 已知边界

- **不做电路仿真**：只判连通与规则，不算电压电流，不模拟 LED 亮灭。
- **面包板电源轨默认整条相通**：`breadboardBuilder` 支持 `powerRailSplit`（中分）与 `railGroupSegments`（N 段），但 micro:bit 插件尚未开启，等实物确认（ROADMAP Q10）。
- **课程对照只有 UNO**：micro:bit 暂无课程材料，`courses: []`。
- **不做跨板电路转换**：切换布局清空画布（需求 6.2 明确要求）。
