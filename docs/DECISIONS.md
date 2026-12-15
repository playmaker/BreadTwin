# 设计决策记录（DECISIONS.md）

每条记录一个影响后续迭代的决策：背景、选择、被否决的方案、代价。按时间排序。改动这些决策时请追加新记录而不是改写旧的。

---

## ADR-001 电源身份用"角色"而不是电压

**状态**：已采纳（2026-12-15，micro:bit 插件化时）

**背景**：v1 只有 UNO，`PowerIdentity` 是 `board-5v | board-3v3 | board-vin`，`PinCapabilities` 是 `power5V | power3V3 | vin`。加 micro:bit 时发现同样一个"3.3V"，在 UNO 上是课程未用的次电源（G07 要提醒），在 micro:bit 上是主电源（M12 明确不要提醒）。按电压写死的 32 处规则判断语义相反。

**选择**：节点声明 `power: "logic" | "aux" | "gnd"`，规则只问角色，文案从 `board.powerNames` 取名字。`logicVoltage` / `auxVoltage` 只作为元数据保留。

**被否决**：
- *文案模板替换*（把"5V"换成"3V3"）：掩盖不了语义差异，M05（5V 供电元件输出接 P 脚）根本表达不出来。
- *给每块板写一整套规则*：LED、按钮、舵机规则在两块板上完全一样，重复 600 行。

**代价**：读规则代码时看到的是 `isLogic()` 而不是 `=== "5V"`，需要先接受"角色"这个间接层。

---

## ADR-002 一块板 = 一个插件目录，自动发现

**状态**：已采纳

**背景**：v1 的板卡、课程、测试电路分散在 `boards/`、`courses/` 两个目录加一个 registry，加一块板要改 5 个文件。

**选择**：`BoardPlugin` 契约把 `profile / boardRules / ruleCatalog / courses / testCircuits` 收进 `src/domain/plugins/<board>/`，`registry.ts` 用 `import.meta.glob("./*/index.ts")` 发现。排序规则 `PLUGIN_ORDER = ["uno-shield-mini"]` 保证 UNO 是默认板，其余按 id 字母序。

**被否决**：*显式注册表*（在 registry 里 import 每个插件）。多一步手工操作，而且会让 registry 依赖每个插件文件，插件再依赖 registry 的 `getNodeById` 就形成循环（实际踩过，见 ADR-006）。

**代价**：`import.meta.glob` 是 Vite 特性，测试和 `scripts/` 里加载 registry 必须经过 `createServer().ssrLoadModule`，不能直接 `node` 跑。

---

## ADR-003 视觉用声明式图元，画布无板名分支

**状态**：已采纳

**背景**：v1 `BoardVisualLayout` 有 `unoPcb / usbPort / dcJack / shieldPcb` 四个 UNO 专用字段，`BoardSvg` 里用 `capabilities.power5V` 决定丝印颜色。

**选择**：`primitives: VisualPrimitive[]`（`rect | circle | text | led-matrix`），一个 `Primitive` 组件渲染。引脚颜色由 `power` 角色与 `signals` 类型决定。行标从节点 `breadboardPos.rowLabel` 取。

**验证**：`grep -c "uno\|microbit\|DFR0100" src/ui/canvas/BoardSvg.tsx` 为 0。

**代价**：图元种类有限，复杂外形（比如 USB-C 口的椭圆）要拼多个 rect/circle。

---

## ADR-004 舵机 S01/S02 的编号映射由插件完成

**状态**：已采纳

**背景**：需求文档里 UNO 的 `S02 = 舵机接 VIN`，micro:bit 的 `S02 = 舵机接 3V3`。两者在角色模型里一个是 `aux`、一个是 `logic`，没有统一映射。

**选择**：核心对"舵机红线接了板上非地电源"统一报 `S01`。插件追加一条 `BoardRule`，在本板语义下属于 S02 的角色上再报一条 `S02`。`coreRuleText` 不含 S02。

**代价**：同一根线会同时报 S01 和 S02（TC15、TM15 都是这样）。需求原文把这两条视为同一错误的两种情形，可以接受；如果家长反馈重复，可以在插件规则里改为"重标"而非"追加"。

---

## ADR-005 切换布局清空画布，不做跨板转换

**状态**：已采纳（需求 6.2 明确要求）

**选择**：`REQUEST_SWITCH_LAYOUT` 空画布直接切；有内容进入 `pendingLayoutSwitch`，UI 弹窗三选一（取消 / 保存并切换 / 不保存直接切换）；确认后 `pushCircuit` 换 `layoutId` 并清空，可撤销。

**不做自动转换的原因**：UNO 的 D13 和 micro:bit 的 P0 没有对应关系，自动映射会产出看似合法实则错误的接线，比清空更危险。

---

## ADR-006 旧文件缺 `layoutId` 时按默认板打开

**状态**：已采纳（需求 6.3 要求兼容第一版）

**背景**：v1 的 `parseProjectJson` 对缺 `layoutId` 的文件返回错误。第一版已交付的工程文件理论上都带 `layoutId`，但需求明确要求"打开没有布局标识的旧工程文件时按 UNO 布局打开，不能报错"。

**选择**：`layoutId = isNonEmptyString(parsed.layoutId) ? parsed.layoutId : DEFAULT_BOARD_ID`。`DEFAULT_BOARD_ID` 是 `BOARD_PLUGINS[0].profile.id`，由 `PLUGIN_ORDER` 保证是 UNO。

**代价**：`DEFAULT_BOARD_ID` 依赖插件排序；如果有人改 `PLUGIN_ORDER`，旧文件会默认打开到别的板。

---

## ADR-007 `getBoardCheckOptions` 是调用规则引擎的唯一入口

**状态**：已采纳（踩坑后固化）

**背景**：`analyzeAndCheck` 的参数是 `CheckOptions { course, boardRules, ruleCatalog }`。micro:bit 插件开发时，`App.tsx` 和 `editorReducer.ts` 只传了 `boardRules` 没传 `ruleCatalog`，导致 M 系列规则全部以 `info` 级别出现；同时参数判别写成 `"course" in options`，把整个 options 对象包成了 `course`，插件规则一条都没执行。单元测试因为手动传了完整参数没抓到，e2e 抓到了。

**选择**：`getBoardCheckOptions(layoutId)` 一次返回 `{ boardRules, ruleCatalog }`，调用方用展开 `...getBoardCheckOptions(layoutId)`，没有机会漏传。参数判别改为 `isCourseContext(value)`（检查 `"id" in value`）。

**教训**：涉及"两个必须一起传的参数"时，把它们合成一个返回值。

---

## ADR-008 规则参考文档由脚本生成

**状态**：已采纳

**背景**：三块目录（核心 + 两个插件）共 62 条规则，40 个测试电路，手写清单必然漂移。

**选择**：`scripts/gen-rules-doc.mjs` 读三个目录与 `testCircuits[].expected`，输出 `docs/RULES.md`，区分"触发层"与"文案来源"。`make docs` 重新生成。

**代价**：规则的触发条件（什么情况下报）没有写进文档，只能看源码。目录里只有标题和建议。

---

## ADR-009 验证走 ego-browser，不走 Playwright

**状态**：已采纳

**背景**：用户指定用 ego-browser skill 做端到端验证。

**选择**：`scripts/verify/verify.mjs` 封装 ego-browser，`launch / doctor / drive <feature> / cleanup / all`。每次运行独立端口（默认 5188，避开用户的 5178）与独立 TaskSpace。

**实测定下的约束**：
- 指针事件之间必须 `waitForTimeout(60)`，否则 React 把拖动识别成点击。
- kit 磁贴的可访问名包含缩略图 SVG 里的 `+`/`-` 文字，选择器要用 `name*=`。
- viewBox 每块板不同，坐标换算要从 SVG 读 viewBox。

**被否决**：*Playwright*：用户明确不用。
