import { formatOhms, supplyTypeLabel } from "./messages";
import type { PowerView } from "./powerView";

type Text = PowerView["text"];

export const CORE_RULE_TEXT = {
  G01: {
    severity: "info",
    title: "存在未插入孔位的引脚或悬空线头",
    suggestion: "把悬空的元件引脚或导线端点插到对应的面包板孔或排针孔里。",
  },
  G02: {
    severity: "error",
    title: "元件两脚插在同一半排被内部短接",
    suggestion: "把其中一脚换到另一列，或跨过面包板中间凹槽放到另一侧。",
  },
  G03: {
    severity: "info",
    title: "冗余导线",
    suggestion: "这根线两端原本就处于同一连通网络，可以去掉以保持布线清晰。",
  },
  G04: (t: Text) => ({
    severity: "error",
    title: "电源与地直接短路",
    suggestion: "通电前请立即检查并拆除导致电源和地直接连通的导线。",
    message: (name: string) =>
      `${name} 和 ${t.gnd} 被直接连在一起了（短路）。请先断电，检查这几根线。`,
  }),
  G05: {
    severity: "error",
    title: "两个控制引脚直接短接",
    suggestion: "把直接连在一起的两个信号引脚分开，避免高低电平冲突。",
  },
  G06: (t: Text) => ({
    severity: "error",
    title: "电路缺少接地",
    suggestion: `请将回路地线接到${t.shield}的 ${t.gnd} 排针上。`,
    message: () => `电路没有接到 ${t.gnd}。请把地线接到${t.shield}的 ${t.gnd} 排针上。`,
  }),
  G08: {
    severity: "error",
    title: "同一个孔位重复插入了多个对象",
    suggestion: "实物面包板和排针孔每个孔只能插 1 根引脚或导线，请把多余的移到同一排的空孔里。",
  },
  G09: {
    severity: "info",
    title: "导线颜色与课程颜色约定不同",
    suggestion: "按 DFR0100 官方约定：红=电源、黑=GND、绿=数字口、蓝=模拟口，便于对照检查。",
  },
  L01: {
    severity: "error",
    title: "LED 缺少限流电阻",
    suggestion: "在 LED 回路中串联一只 220Ω 电阻（长脚侧或短脚侧均可），防止电流过大烧坏 LED。",
  },
  L02: {
    severity: "error",
    title: "LED 限流电阻阻值过小",
    suggestion: "官方教程说明 LED 限流电阻不能小于 100Ω，课程统一使用 220Ω。",
  },
  L03: {
    severity: "warning",
    title: "LED 限流电阻不是课程常用的 220Ω",
    suggestion: "建议改用 220Ω（红红棕金）；阻值偏大时 LED 会明显偏暗。",
  },
  L04: {
    severity: "error",
    title: "LED 正负极接反",
    suggestion: "长脚（+）应经限流电阻通向控制脚或电源，短脚（-）通向 GND。",
  },
  L05: {
    severity: "warning",
    title: "LED 直接接在电源与 GND 之间",
    suggestion: "这样接 LED 会常亮且不能由程序控制，请改接到课程指定的控制脚。",
  },
  L07: {
    severity: "warning",
    title: "多只 LED 共用了一只限流电阻",
    suggestion: "建议每只 LED 各自串联一只 220Ω 电阻，避免多灯同时点亮时亮度不均或变暗。",
  },
  L08: {
    severity: "info",
    title: "无法判断 LED 方向",
    suggestion: "请检查 LED 两端是否分别连接到控制脚/电源与 GND。",
  },
  R01: {
    severity: "error",
    title: "共阴 RGB 公共脚未接 GND",
    suggestion: "把共阴 RGB LED 的公共阴极（最长脚）接到 GND。",
  },
  R02: {
    severity: "error",
    title: "RGB LED 通道缺少合适限流电阻",
    suggestion: "为 R、G、B 三个引脚各自串联一只 220Ω 电阻（不得小于 100Ω）。",
  },
  R03: {
    severity: "error",
    title: "共阴 RGB 公共脚接到了电源或控制脚",
    suggestion: "课程使用共阴 RGB，公共脚应接 GND；若实物是共阳 RGB 需另行核对。",
  },
  B01: {
    severity: "error",
    title: "四脚按钮未正确跨凹槽或两侧被短接",
    suggestion: "把四脚按钮旋转 90° 并横跨面包板中间凹槽，确保两侧引脚不落在同一半排。",
  },
  B03: {
    severity: "error",
    title: "按下按钮会造成电源与 GND 短路",
    suggestion: "按钮一侧接电源，另一侧应接控制脚并经下拉电阻再到 GND，切勿直连 GND。",
  },
  Z01: {
    severity: "error",
    title: "蜂鸣器 + 脚未接控制脚",
    suggestion: "把蜂鸣器标有 + 的引脚接到控制脚。",
  },
  Z02: {
    severity: "error",
    title: "蜂鸣器负极未接 GND",
    suggestion: "把蜂鸣器另一只引脚接到 GND。",
  },
  Z03: {
    severity: "warning",
    title: "蜂鸣器可能接反",
    suggestion: "标有 + 的脚应接控制脚，另一脚接 GND。",
  },
  P01: {
    severity: "error",
    title: "光敏分压节点未接模拟口",
    suggestion: "把 10kΩ 电阻与光敏二极管相连的中间节点接到模拟口。",
  },
  P03: {
    severity: "warning",
    title: "光敏二极管正负极方向与课程相反",
    suggestion: "请对照课程图：长脚（+）接分压点，短脚（-）接 GND。",
  },
  T02: {
    severity: "error",
    title: "LM35 中间信号脚未接模拟口",
    suggestion: "把 LM35 中间脚接到模拟口。",
  },
  K02: {
    severity: "error",
    title: "电位器中间脚未接模拟口",
    suggestion: "把电位器中间滑动脚接到模拟口。",
  },
  S02: {
    severity: "error",
    title: "舵机红线接到了板上其他电源",
    suggestion: "请改用独立稳压约 5V 电源并与主控板共地。",
  },
  S04: {
    severity: "error",
    title: "舵机所接外部电源不是稳压约 5V",
    suggestion: "禁止用套件 6xAA 电池盒和 9V 方块电池给舵机供电，请改用成品稳压约 5V 电源（建议额定输出至少 2A）并与主控板共地。",
  },
  S05: {
    severity: "error",
    title: "舵机地线未与主控板共地",
    suggestion: "把舵机棕/黑地线接到外接电源负极，并将外接电源负极接到 GND。",
  },
  S06: {
    severity: "error",
    title: "外接电源与主控板未共地",
    suggestion: "请用黑色导线将外接稳压电源的负极（-）接到 GND。",
  },
  S07: {
    severity: "error",
    title: "外接电源正极与板上电源短接",
    suggestion: "两路电源只能共地，绝不能把外接电源正极和板上的电源连在一起。",
  },
  S08: {
    severity: "error",
    title: "舵机信号线未接控制脚",
    suggestion: "把舵机信号线（黄/橙）接到控制脚。",
  },
  S10: {
    severity: "error",
    title: "舵机三线顺序接错",
    suggestion: "请核对舵机线序：红 = 外接稳压约 5V 正极，棕/黑 = 地（与主控板共地），黄/橙 = 信号脚。",
  },
  S11: {
    severity: "info",
    title: "舵机红线尚未连接",
    suggestion: "没有合格的独立稳压约 5V 电源时，课程允许舵机先不接电练习。",
  },
  S12: {
    severity: "pass",
    title: "舵机供电符合课程规则",
    suggestion: "独立稳压约 5V 供电，与主控板仅共地，接线规范。",
  },
} as const;

export function extSupplyIs5v(ext: { supplyType: string }): boolean {
  return ext.supplyType === "regulated-5v";
}

export { formatOhms, supplyTypeLabel };
