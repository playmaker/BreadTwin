# BreadTwin 面包板孪生台

BreadTwin 是本地离线运行的 Web 接线设计与检查工具。它按真实物理布局还原面包板电路：**DFR0100 套件**（DFRduino UNO R3、原型扩展板与 170 孔迷你面包板）和 **micro:bit V2 + MBT0009 扩展板 + 400 孔面包板**（3.3V 逻辑电平，带 5V/3V3 混用检查）。支持磁吸接线、实时电气连通高亮、按开发板切换的自动规则检查与课程参考对照。运行期不依赖账号和网络请求。每块开发板是一个独立插件（`src/domain/plugins/<board>/`），新增板卡不改核心代码。

![BreadTwin 面包板孪生台界面](docs/screenshot.png)

## 功能概览

- **两块开发板，插件形式。** 工具栏下拉即可切换：UNO R3 + 原型扩展板 + 170 孔迷你面包板；micro:bit V2 + MBT0009 扩展板 + 400 孔面包板（19 个 P 脚、5V/3V3/GND 各 4 孔、带电源轨）。每块板自带节点定义、视觉图元、专属规则、课程与测试电路，放在 `src/domain/plugins/<board>/` 下自动注册。
- **布局切换有保护。** 空画布直接切换；有元件时弹出确认（可先保存工程），切换后清空画布，支持撤销。工程文件记录布局标识，第一版无布局字段的旧文件自动按 UNO 打开。
- **磁吸接线与交互编辑。** 支持拖放或点击放置 10 类套件元件（左侧带矢量缩略图）、软脚元件单脚弯折、按起点自动配色的磁吸拉线、一步拖动已接入线头改孔、双击导线增删弯曲控制点、单孔防重插拦截、100 步撤销重做以及画布缩放平移。
- **电气连通分析与三级规则检查。** 电路逻辑模型与 SVG 视图分离，通过并查集与跨电阻路径搜索实现错误、提醒、信息三级检查。通用规则按**电源角色**（主电源 / 辅助电源 / 地）而非电压编写，同一套规则在 5V 的 UNO 和 3.3V 的 micro:bit 上都成立：LED 与电阻（L01 到 L08）、共阴 RGB（R01 到 R04）、轻触按钮（B01 到 B04）、蜂鸣器（Z01 到 Z03）、光敏分压（P01 到 P04）、LM35（T01、T02）、电位器（K01 到 K03）、舵机独立稳压 5V 供电（S01 到 S12）。板专属规则随插件走：UNO 的 G07（VIN/3.3V 提醒）、U01（串口脚）、U02（PWM）；micro:bit 的 M01 到 M11（3V3 短路、5V 接 3V3 或 P 脚、5V 供电元件输出接 P 脚、点阵/按钮共用脚、P12 保留脚、P8/P9 NFC）。点击检查结果可在画布上定位高亮。
- **课程参考与本地工程。** 内置 DFR0100 第 3 到第 9 周共 9 个实验的清单、脚号表和 0 错误参考电路，支持并排对照、半透明叠加和自定义参考电路。支持 `.breadtwin.json` 工程文件读写、浏览器本地草稿自动保存以及 2 倍高清 PNG 导出（可选附带检查清单）。

## 快速启动

本工具运行在 macOS 或任何带现代浏览器的本机环境，需要 Node.js（用于构建）和 `pnpm`，运行离线静态服务时调用本机 `python3` 或 `node`。

1. 安装依赖并构建离线产物。

```bash
make install
make build
```

2. 启动本地离线服务（默认监听 `http://127.0.0.1:5178` 并自动打开浏览器）。

```bash
make start
```

在 macOS 上也可以直接双击项目根目录的 `启动 BreadTwin.command`。断网后刷新页面仍可完整使用。更详细的操作步骤见 [安装与使用说明.md](安装与使用说明.md)。

## 常用维护命令

执行 `make help` 查看全部目标：

| 命令 | 说明 |
| --- | --- |
| `make install` | 运行 `pnpm install` 安装依赖 |
| `make dev` | 启动 Vite 热更新开发服务（`127.0.0.1:5173`） |
| `make build` | 构建纯离线静态产物到 `dist/` |
| `make start` | 后台启动本地静态服务并打开浏览器（可通过 `PORT=5200` 改端口） |
| `make stop` | 停止后台本地服务并清理 PID 文件 |
| `make restart` | 重启本地静态服务 |
| `make status` | 查看当前服务运行状态与 PID |
| `make test` | 运行 Vitest 自动化测试（4 个测试文件，69 个用例，含 TC01 到 TC22、TM01 到 TM20） |
| `make typecheck` | 运行 TypeScript 严格类型检查 |
| `make check` | 依次执行类型检查、全部测试与离线构建 |
| `make verify` | 启动隔离实例并通过 ego-browser 端到端验证全部已映射功能（截图与状态证据在 `artifacts/`） |
| `make docs` | 从源码重新生成 `docs/RULES.md` |
| `make docs-check` | 校验 README 与 `docs/` 引用的路径、命令、计数是否仍然成立 |
| `make examples` | 重新生成并校验 `examples/` 下的 40 个示例工程文件（22 个 UNO + 18 个 micro:bit） |
| `make clean` | 停止服务并删除 `dist/` 与运行临时文件 |

## 设计文档

| 文档 | 内容 |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 分层、领域模型、插件契约、连通分析、规则引擎、编辑状态机、画布指针模型、工程文件格式 |
| [docs/RULES.md](docs/RULES.md) | 全部 62 条规则的归属层、级别、文案与证明电路（脚本生成，`make docs` 重新生成） |
| [docs/DECISIONS.md](docs/DECISIONS.md) | 9 条设计决策的背景、选择、被否决方案与代价 |
| [docs/ROADMAP.md](docs/ROADMAP.md) | 待家长确认的硬件细节、功能缺口、维护入口 |

改了源码后运行 `make docs && make docs-check`，后者会校验文档里引用的每个路径、命令和计数是否仍然成立。

## 目录结构

```text
src/
  domain/                  纯 TypeScript 电路领域层（无 React 与 DOM 依赖）
    plugins/               开发板插件：一块板 = 一个目录，index.ts 默认导出即自动注册
      registry.ts          插件发现、布局查询、课程与测试电路汇总
      kitBuilders.ts       与板绑定的元件/导线构造器 kit(board)
      breadboardBuilder.ts 通用面包板孔位生成（行标、电源轨、分段）
      uno-shield-mini/     UNO R3 + DFR0100：profile / rules / courses / testCircuits
      microbit-v2-mbt0009/ micro:bit V2 + MBT0009：profile / rules / testCircuits
    components/            10 类套件元件目录、4 色环计算与引脚映射
    connectivity/          并查集连通图、按角色的电源身份、占用统计与跨电阻搜索
    rules/                 板卡无关的规则引擎 + 电源角色视图 + 板专属规则接口
    schema/                .breadtwin.json 边界序列化与严格解析器（旧文件兼容）
    __tests__/             领域、规则与布局切换自动化测试
  state/                   编辑器状态机、磁吸吸附几何与本地草稿存储
  ui/
    canvas/                板卡、元件、导线与磁吸交互 SVG 画布
    panels/                顶部工具栏、左侧元件缩略图与课程栏、右侧属性与检查面板
    export/                工程 JSON 下载与高清 PNG 导出
examples/                  40 个可直接导入的示例工程文件（TC01 到 TC22、TM01 到 TM18）
scripts/export-examples.mjs  生成并校验示例工程文件的脚本
scripts/verify/verify.mjs    ego-browser 端到端验证 harness（launch / doctor / drive / cleanup）
scripts/gen-rules-doc.mjs    从源码生成 docs/RULES.md
scripts/check-docs.mjs       校验 README 与 docs/ 的路径、命令、计数是否过期
.pi/skills/verify-breadtwin/  验证技能与功能映射（features/）
启动 BreadTwin.command     macOS 双击离线启动脚本
```

## 端到端验证

单元测试（`make test`）覆盖纯领域层。界面、画布指针交互、文件导入与课程对照通过 `ego-browser` 驱动真实构建产物验证：

```bash
make verify            # 等价于 node scripts/verify/verify.mjs all --port 5188
```

该命令在独立端口启动隔离实例、执行健康检查、逐个驱动 `.pi/skills/verify-breadtwin/features/` 中映射的功能，并在结束时停止实例、关闭浏览器任务空间。截图与 `state.json` 证据保留在 `artifacts/<run-id>/`，不会随清理删除。需要先安装 Ego Lite 并确认 `ego-browser skill` 可用。

## 扩展其他开发板

每块开发板是一个插件目录 `src/domain/plugins/<board-id>/`，`index.ts` 默认导出一个 `BoardPlugin`，`registry.ts` 通过 `import.meta.glob` 自动发现，核心代码无需改动。新增一块板：

1. `profile.ts`：导出 `BoardProfile`。为每个可接线节点声明 `capabilities`：`power: "logic" | "aux" | "gnd"`（主电源 / 板上其他电源 / 地）或 `signals: ["gpio" | "analog" | "pwm" | ...]`，同一丝印的孔共用 `railGroupId`。面包板孔位用 `buildBreadboardNodes` 生成。视觉用声明式 `primitives`（矩形、圆、文字、LED 点阵）而不是板名专用字段。
2. `rules.ts`（可选）：板专属规则是一个 `BoardRule` 数组，拿到连通图与电源角色视图后调用 `add(ruleId, message, targets)`；配套的 `ruleCatalog` 提供严重程度与建议文案。
3. `courses.ts`、`testCircuits.ts`（可选）：课程参考与验收测试电路，用 `kit(profile)` 构造元件。
4. `index.ts`：`export default { profile, boardRules, ruleCatalog, courses, testCircuits }`。

规则引擎只认电源角色，不认电压数字：把元件接到 `logic` 电源在 UNO 上是 5V、在 micro:bit 上是 3V3，规则文案从 `powerNames` 取名字。因此同一套 LED、按钮、舵机规则在新板上直接可用，只有该板真正特有的判断才需要写 `BoardRule`。运行 `make check` 验证连通分析与规则，运行 `make verify` 做端到端验收。

## 安全提醒

软件检查不能代替通电前的人工核对。实际接线前请先拔掉开发板的 USB 线。使用 9G 舵机时请采用独立稳压约 5V 电源供电并与主控板共地，不要将舵机电源接到板上任何电源脚或信号脚，也不要用 6xAA 电池盒或 9V 方块电池。micro:bit 是 3.3V 板，不要把 5V 接到 3V3 或任何 P 脚。

## Author

[playmaker](https://github.com/playmaker)
