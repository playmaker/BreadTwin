# 路线图与待确认事项（ROADMAP.md）

本文记录尚未完成的工作、需要家长确认的硬件细节、以及后续迭代的入口。待确认编号沿用需求文档（Q01–Q07 来自 v0.1，Q08–Q13 来自 micro:bit 补充需求）。

## 1. 待家长确认（按实物照片）

这些项目前按需求文档的默认值建模。确认后只需改对应插件的 `profile.ts`，不涉及核心代码。

| 编号 | 事项 | 当前建模 | 确认后改哪里 |
| --- | --- | --- | --- |
| Q01 | DFR0100 扩展板版本与丝印布局 | 标准 UNO R3 排针顺序：顶 `AREF GND 13..0`，右 5V/GND 各 5 孔，底 `IOREF RESET 3.3V 5V GND GND VIN` + `A0..A5` | `src/domain/plugins/uno-shield-mini/profile.ts` 的 `topLeftPins / topRightPins / bottomPowerPins / bottomAnalogPins` |
| Q02 | 迷你面包板列数行数 | 17 列，上下各 5 行，无电源轨（已确认） | `buildBreadboardNodes({ cols, rowsPerHalf })` |
| Q08 | 实际购买的 micro:bit 扩展板型号 | 默认 MBT0009（自带面包板） | 若是形态 B（只引排针），按需求 3.4 重写 profile 并换一块独立面包板 |
| Q09 | MBT0009 版本与丝印 | 按商品图 V1.0 | `src/domain/plugins/microbit-v2-mbt0009/profile.ts` 的 `PINS_IN_ORDER` |
| Q10 | MBT0009 面包板电源轨是否分段 | **整条相通**（未分段） | `buildBreadboardNodes` 已支持 `powerRailSplit`（中分）与 `railGroupSegments`（N 段），加一个参数即可 |
| Q11 | MBT0009 的 5V 来源与电源轨是否预接电源 | 5V 当作独立 5V 电源处理；电源轨不预接 | 若电源轨预接了 5V/GND，需给轨节点加 `capabilities` |
| Q13 | micro:bit 是否沿用 DFR0100 的元件与接法 | 沿用（元件库相同，无 micro:bit 课程） | 有课程材料后补 `microbit-v2-mbt0009/courses.ts` |

## 2. 功能缺口

### 2.1 micro:bit 课程对照

`microbitMbt0009Plugin.courses` 目前是 `[]`，micro:bit 布局下"课程对照"栏只显示 UNO 实验。需要micro:bit 的课程材料后，按 `uno-shield-mini/courses.ts` 的格式补 9 个实验（清单、脚号表、参考电路、`ruleContext`）。

### 2.2 独立面包板布局（需求 5.2，可选）

`buildBreadboardNodes` 已能生成带电源轨的独立面包板（`hasPowerRails: true`），`CircuitDocument.powerRailSplit` 字段已预留，但还没有对应插件。如果家长另用独立面包板，新建 `plugins/<board>-breadboard/` 即可。

### 2.3 ESP32-S3（需求 3.2 预留）

`rules.test.ts` 里有一个 mock 3.3V 板验证了核心引擎在非 UNO 板上可用（G04 短路检测）。真正接入时需要注意：ESP32 的 GPIO 多数既是 `gpio` 也是 `pwm`，部分脚是 `reserved`（strapping 脚），应声明在 `signals` 里。

### 2.4 规则触发条件写入文档

`RULES.md` 目前只有标题和建议，没有"什么情况下报"。如果要补，需要扩展 `RuleCatalogEntry` 加 `trigger` 字段，再让 `gen-rules-doc.mjs` 输出。

## 3. 已知限制

- **不做仿真**：不计算电压电流，LED 是否真的亮取决于程序，工具只判接线。
- **单孔单插**：面包板孔与排针孔 `maxConnections: 1`，外接电源端子 `Infinity`。这是实物约束，不是限制。
- **撤销上限 100 步**（`MAX_UNDO_HISTORY`）。
- **电源轨**：micro:bit 面包板的四条电源轨默认整条相通，与常见 400 孔面包板实物可能有差异（见 Q10）。

## 4. 验证状态

| 日期 | 范围 | 结果 |
| --- | --- | --- |
| 2026-12-14 | v1 UNO 交付 | TC01–TC22 全过，3 条 e2e |
| 2026-12-15 | 插件化重构 | 41 单元测试零回归，3 条 e2e 零回归 |
| 2026-12-15 | micro:bit 插件 | TM01–TM20 全过，新增 1 条 e2e（`switch-layout-microbit`） |

重跑：`make check && make verify`。

## 5. 维护入口

| 想做什么 | 看哪里 |
| --- | --- |
| 加一块新开发板 | ARCHITECTURE.md §4 + README「扩展其他开发板」 |
| 加一条规则 | ARCHITECTURE.md §6.1；核心规则改 `checkCircuit.ts`，板专属改插件 `rules.ts`；改完 `make docs` |
| 改规则文案 | 核心 `coreRuleText.ts`；板专属插件 `rules.ts` 里的 `*_RULE_CATALOG` |
| 改画布外观 | 插件 `profile.ts` 的 `primitives`；新增图元种类改 `types.ts` + `BoardSvg.tsx` 的 `Primitive` |
| 加端到端配方 | `.pi/skills/verify-breadtwin/features/` 加文件 + `scripts/verify/verify.mjs` 加 `DRIVE_SCRIPTS` |
| 核对文档是否过期 | `node scripts/check-docs.mjs` |
