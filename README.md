# BreadTwin 面包板孪生台

BreadTwin 是本地离线运行的 Web 接线设计与检查工具。当前版本还原 DFR0100 套件（DFRduino UNO R3、原型扩展板与 170 孔迷你面包板）的真实物理布局，支持磁吸接线、实时电气连通高亮、自动规则检查与课程参考对照。运行期不依赖账号和网络请求，架构支持通过新增声明式板卡配置扩展独立面包板或 ESP32-S3 等其他开发板。

![BreadTwin 面包板孪生台界面](docs/screenshot.png)

## 功能概览

- **真实硬件布局。** 内置 DFR0100 UNO R3、原型扩展板丝印（数字口 0 到 13 与 PWM `~` 标记、USB 串口 TX 与 RX 标记、右侧红黑 5V 与 GND 排、底部电源排与 A0 到 A5）以及居中 17 列、上下各 5 行的 170 孔迷你面包板。
- **磁吸接线与交互编辑。** 支持拖放或点击放置 10 类套件元件（左侧带矢量缩略图）、软脚元件单脚弯折、按起点自动配色的磁吸拉线、一步拖动已接入线头改孔、双击导线增删弯曲控制点、单孔防重插拦截、100 步撤销重做以及画布缩放平移。
- **电气连通分析与三级规则检查。** 电路逻辑模型与 SVG 视图分离，通过并查集与跨电阻路径搜索实现错误、提醒、信息三级检查，覆盖通用电气规则（G01 到 G09、U01、U02）、LED 与电阻（L01 到 L08）、共阴 RGB（R01 到 R04）、轻触按钮（B01 到 B04）、蜂鸣器（Z01 到 Z03）、光敏分压（P01 到 P04）、LM35（T01、T02）、电位器（K01 到 K03）以及第 9 周舵机独立稳压 5V 供电规则（S01 到 S12）。点击检查结果可在画布上定位高亮。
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
| `make test` | 运行 Vitest 自动化测试（3 个测试文件，41 个用例，含 TC01 到 TC22） |
| `make typecheck` | 运行 TypeScript 严格类型检查 |
| `make check` | 依次执行类型检查、全部测试与离线构建 |
| `make verify` | 启动隔离实例并通过 ego-browser 端到端验证全部已映射功能（截图与状态证据在 `artifacts/`） |
| `make examples` | 重新生成并校验 `examples/` 下的 22 个示例工程文件 |
| `make clean` | 停止服务并删除 `dist/` 与运行临时文件 |

## 目录结构

```text
src/
  domain/                  纯 TypeScript 电路领域层（无 React 与 DOM 依赖）
    boards/                声明式板卡与面包板构建器（扩展新板卡的入口）
    components/            10 类套件元件目录、4 色环计算与引脚映射
    connectivity/          并查集连通图、电源身份、占用统计与跨电阻搜索
    courses/               第 3 到第 9 周参考电路与 TC01 到 TC22 测试电路
    rules/                 中文规则配置表与三层规则检查引擎
    schema/                .breadtwin.json 边界序列化与严格解析器
    __tests__/             领域与规则自动化测试
  state/                   编辑器状态机、磁吸吸附几何与本地草稿存储
  ui/
    canvas/                板卡、元件、导线与磁吸交互 SVG 画布
    panels/                顶部工具栏、左侧元件缩略图与课程栏、右侧属性与检查面板
    export/                工程 JSON 下载与高清 PNG 导出
examples/                  22 个可直接导入的示例工程文件（TC01 到 TC22）
scripts/export-examples.mjs  生成并校验示例工程文件的脚本
scripts/verify/verify.mjs    ego-browser 端到端验证 harness（launch / doctor / drive / cleanup）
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

所有开发板的排针丝印、物理坐标、逻辑电平（5V 或 3.3V）、引脚能力与内部汇流排都声明在 `src/domain/boards/` 中。新增独立 830 孔面包板或 ESP32-S3 等 3.3V 开发板时，按以下步骤操作：

1. 在 `src/domain/boards/` 下新增一份 `BoardProfile` 定义文件（可复用 `buildBreadboardNodes` 生成带电源轨的面包板孔位）。
2. 在 `src/domain/boards/registry.ts` 中注册该板卡。
3. 运行 `make check` 验证连通分析与板卡逻辑电平检查。

## 安全提醒

软件检查不能代替通电前的人工核对。实际接线前请先拔掉开发板的 USB 线。使用 9G 舵机时请采用独立稳压约 5V 电源供电并与 UNO 共地，不要将舵机电源接到 UNO 5V、VIN、GPIO、6xAA 电池盒或 9V 方块电池。

## Author

[playmaker](https://github.com/playmaker)
