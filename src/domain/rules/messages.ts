import type { RuleSeverity } from "../types";

export interface RuleTemplate {
  ruleId: string;
  severity: RuleSeverity;
  title: string;
  suggestion?: string;
}

export const RULE_CATALOG: Readonly<Record<string, RuleTemplate>> = {
  G01: {
    ruleId: "G01",
    severity: "info",
    title: "存在未插入孔位的引脚或悬空线头",
    suggestion: "把悬空的元件引脚或导线端点插到对应的面包板孔或排针孔里。",
  },
  G02: {
    ruleId: "G02",
    severity: "error",
    title: "元件两脚插在同一半排被内部短接",
    suggestion: "把其中一脚换到另一列，或跨过面包板中间凹槽放到另一侧。",
  },
  G03: {
    ruleId: "G03",
    severity: "info",
    title: "冗余导线",
    suggestion: "这根线两端原本就处于同一连通网络，可以去掉以保持布线清晰。",
  },
  G04: {
    ruleId: "G04",
    severity: "error",
    title: "电源与地直接短路",
    suggestion: "通电前请立即检查并拆除导致电源和地直接连通的导线。",
  },
  G05: {
    ruleId: "G05",
    severity: "error",
    title: "两个控制引脚直接短接",
    suggestion: "把直接连在一起的两个数字或模拟引脚分开，避免高低电平冲突。",
  },
  G06: {
    ruleId: "G06",
    severity: "error",
    title: "电路缺少接地（GND）",
    suggestion: "请将回路地线接到扩展板的 GND 排针上。",
  },
  G07: {
    ruleId: "G07",
    severity: "warning",
    title: "电源电平与当前开发板常用规则不符",
    suggestion: "课程在 UNO 上使用 5V 和 GND；如接 3.3V 或 VIN 请确认是否有意这样做。",
  },
  G08: {
    ruleId: "G08",
    severity: "error",
    title: "同一个孔位重复插入了多个对象",
    suggestion: "实物面包板和排针孔每个孔只能插 1 根引脚或导线，请把多余的移到同一排的空孔里。",
  },
  G09: {
    ruleId: "G09",
    severity: "info",
    title: "导线颜色与课程颜色约定不同",
    suggestion: "按 DFR0100 官方约定：红=5V、黑=GND、绿=数字口、蓝=模拟口，便于对照检查。",
  },
  U01: {
    ruleId: "U01",
    severity: "warning",
    title: "占用了 USB 串口引脚（D0 / D1）",
    suggestion: "数字脚 0（RX）和 1（TX）用于 USB 通信，接上元件可能导致 Mind+ 上传程序失败，建议改用其他数字脚。",
  },
  U02: {
    ruleId: "U02",
    severity: "warning",
    title: "PWM 实验接到了非 PWM 引脚",
    suggestion: "UNO 上带 ~ 标记的 PWM 脚是 3、5、6、9、10、11，请改接到带 ~ 的引脚。",
  },
  L01: {
    ruleId: "L01",
    severity: "error",
    title: "LED 缺少限流电阻",
    suggestion: "在 LED 回路中串联一只 220Ω 电阻（长脚侧或短脚侧均可），防止电流过大烧坏 LED。",
  },
  L02: {
    ruleId: "L02",
    severity: "error",
    title: "LED 限流电阻阻值过小",
    suggestion: "官方教程说明 LED 限流电阻不能小于 100Ω，课程统一使用 220Ω。",
  },
  L03: {
    ruleId: "L03",
    severity: "warning",
    title: "LED 限流电阻不是课程常用的 220Ω",
    suggestion: "建议改用 220Ω（红红棕金）；阻值偏大时 LED 会明显偏暗。",
  },
  L04: {
    ruleId: "L04",
    severity: "error",
    title: "LED 正负极接反",
    suggestion: "长脚（+）应经限流电阻通向数字脚或 5V，短脚（-）通向 GND。",
  },
  L05: {
    ruleId: "L05",
    severity: "warning",
    title: "LED 直接接在 5V 与 GND 之间",
    suggestion: "这样接 LED 会常亮且不能由程序控制，请改接到课程指定的数字脚。",
  },
  L06: {
    ruleId: "L06",
    severity: "warning",
    title: "LED 数字脚号与所选课程实验不一致",
    suggestion: "如按课程程序运行，请把 LED 接到实验脚号表指定的数字脚。",
  },
  L07: {
    ruleId: "L07",
    severity: "warning",
    title: "多只 LED 共用了一只限流电阻",
    suggestion: "建议每只 LED 各自串联一只 220Ω 电阻，避免多灯同时点亮时亮度不均或变暗。",
  },
  L08: {
    ruleId: "L08",
    severity: "info",
    title: "无法判断 LED 方向",
    suggestion: "请检查 LED 两端是否分别连接到控制脚/电源与 GND。",
  },
  R01: {
    ruleId: "R01",
    severity: "error",
    title: "共阴 RGB 公共脚未接 GND",
    suggestion: "把共阴 RGB LED 的公共阴极（最长脚）接到扩展板 GND。",
  },
  R02: {
    ruleId: "R02",
    severity: "error",
    title: "RGB LED 通道缺少合适限流电阻",
    suggestion: "为 R、G、B 三个引脚各自串联一只 220Ω 电阻（不得小于 100Ω）。",
  },
  R03: {
    ruleId: "R03",
    severity: "error",
    title: "共阴 RGB 公共脚接到了 5V 或控制脚",
    suggestion: "第 6 周课程使用共阴 RGB，公共脚应接 GND；若实物是共阳 RGB 需另行核对。",
  },
  R04: {
    ruleId: "R04",
    severity: "warning",
    title: "RGB 引脚号与课程不一致",
    suggestion: "第 6 周课程接法为 R 接 9、G 接 10、B 接 11。",
  },
  B01: {
    ruleId: "B01",
    severity: "error",
    title: "四脚按钮未正确跨凹槽或两侧被短接",
    suggestion: "把四脚按钮旋转 90° 并横跨面包板中间凹槽，确保两侧引脚不落在同一半排。",
  },
  B02: {
    ruleId: "B02",
    severity: "warning",
    title: "按钮输入脚缺少下拉电阻",
    suggestion: "在按钮读入的数字脚与 GND 之间加一只 220Ω 下拉电阻，避免未按下时乱触发。",
  },
  B03: {
    ruleId: "B03",
    severity: "error",
    title: "按下按钮会造成 5V 与 GND 短路",
    suggestion: "按钮一侧接 5V，另一侧应接数字脚并经下拉电阻再到 GND，切勿直连 GND。",
  },
  B04: {
    ruleId: "B04",
    severity: "info",
    title: "按钮下拉电阻阻值与课程不同",
    suggestion: "第 5 周课程使用 220Ω 下拉电阻（若使用 10kΩ 通常也能正常工作）。",
  },
  Z01: {
    ruleId: "Z01",
    severity: "error",
    title: "蜂鸣器 + 脚未接数字脚",
    suggestion: "把蜂鸣器标有 + 的引脚接到数字脚（课程用脚 8）。",
  },
  Z02: {
    ruleId: "Z02",
    severity: "error",
    title: "蜂鸣器负极未接 GND",
    suggestion: "把蜂鸣器另一只引脚接到扩展板 GND。",
  },
  Z03: {
    ruleId: "Z03",
    severity: "warning",
    title: "蜂鸣器可能接反",
    suggestion: "标有 + 的脚应接数字脚（课程用 8），另一脚接 GND。",
  },
  P01: {
    ruleId: "P01",
    severity: "error",
    title: "光敏分压节点未接模拟口",
    suggestion: "把 10kΩ 电阻与光敏二极管相连的中间节点接到模拟口 A0。",
  },
  P02: {
    ruleId: "P02",
    severity: "warning",
    title: "光敏分压电阻阻值与课程不同",
    suggestion: "第 7 周课程提醒：与光敏二极管串联的分压电阻是 10kΩ（棕黑橙金），不要误用 220Ω。",
  },
  P03: {
    ruleId: "P03",
    severity: "warning",
    title: "光敏二极管正负极方向与课程相反",
    suggestion: "请对照课程图 9-1：长脚（+）接 A0 分压点，短脚（-）接 GND。",
  },
  P04: {
    ruleId: "P04",
    severity: "error",
    title: "光敏分压电路缺少 5V 或 GND",
    suggestion: "确认分压回路完整：5V 经 10kΩ 电阻到分压点（A0 与光敏长脚），光敏短脚接 GND。",
  },
  T01: {
    ruleId: "T01",
    severity: "error",
    title: "LM35 电源或地引脚接错",
    suggestion: "字样面朝自己时，从左到右应依次为 5V、A0、GND。5V 与 GND 接反可能发烫，通电前请再次核对。",
  },
  T02: {
    ruleId: "T02",
    severity: "error",
    title: "LM35 中间信号脚未接模拟口",
    suggestion: "把 LM35 中间脚接到模拟口 A0。",
  },
  K01: {
    ruleId: "K01",
    severity: "error",
    title: "电位器两端未分别接 5V 和 GND",
    suggestion: "把电位器左右两端分别接到 5V 和 GND。",
  },
  K02: {
    ruleId: "K02",
    severity: "error",
    title: "电位器中间脚未接模拟口",
    suggestion: "把电位器中间滑动脚接到模拟口 A0。",
  },
  S01: {
    ruleId: "S01",
    severity: "error",
    title: "舵机红线接到了板载 5V（违反第 9 周规则）",
    suggestion: "请改接到独立稳压约 5V 电源的正极，并把外接电源负极与 UNO 的 GND 共地。",
  },
  S02: {
    ruleId: "S02",
    severity: "error",
    title: "舵机红线接到了 VIN",
    suggestion: "课程禁止把舵机电源接到 VIN，请改用独立稳压约 5V 电源并与 UNO 共地。",
  },
  S03: {
    ruleId: "S03",
    severity: "error",
    title: "舵机电源接到了信号脚（GPIO）",
    suggestion: "舵机不能由信号脚供电，请把红线接到独立稳压约 5V 电源的正极，并与 UNO 共地。",
  },
  S04: {
    ruleId: "S04",
    severity: "error",
    title: "舵机所接外部电源不是稳压约 5V",
    suggestion: "课程禁止用套件 6xAA 电池盒和 9V 方块电池给舵机供电，请改用成品稳压约 5V 电源（建议额定输出至少 2A）并与 UNO 共地。",
  },
  S05: {
    ruleId: "S05",
    severity: "error",
    title: "舵机地线未与 UNO 共地",
    suggestion: "把舵机棕/黑地线接到外接电源负极，并将外接电源负极接到扩展板 GND。",
  },
  S06: {
    ruleId: "S06",
    severity: "error",
    title: "外接电源与 UNO 未共地",
    suggestion: "请用黑色导线将外接稳压电源的负极（-）接到扩展板 GND。",
  },
  S07: {
    ruleId: "S07",
    severity: "error",
    title: "外接电源正极与板载 5V 或 VIN 短接",
    suggestion: "两路电源只能共地，绝不能把外接电源正极和板子的 5V 或 VIN 连在一起。",
  },
  S08: {
    ruleId: "S08",
    severity: "error",
    title: "舵机信号线未接数字脚",
    suggestion: "把舵机信号线（黄/橙）接到数字脚，第 9 周课程用脚 9。",
  },
  S09: {
    ruleId: "S09",
    severity: "warning",
    title: "舵机信号脚号与第 9 周课程不同",
    suggestion: "第 9 周课程使用数字脚 9 控制舵机。",
  },
  S10: {
    ruleId: "S10",
    severity: "error",
    title: "舵机三线顺序接错",
    suggestion: "请核对舵机线序：红 = 外接稳压约 5V 正极，棕/黑 = 地（与 UNO 共地），黄/橙 = 数字信号脚。",
  },
  S11: {
    ruleId: "S11",
    severity: "info",
    title: "舵机红线尚未连接",
    suggestion: "没有合格的独立稳压约 5V 电源时，课程允许舵机先不接电练习。",
  },
  S12: {
    ruleId: "S12",
    severity: "pass",
    title: "舵机供电符合第 9 周课程规则",
    suggestion: "独立稳压约 5V 供电，与 UNO 仅共地，接线规范。",
  },
  C01: {
    ruleId: "C01",
    severity: "warning",
    title: "引脚号与所选课程实验不同",
    suggestion: "若打算直接运行课程积木程序，请按实验脚号表接线。",
  },
};

export function formatOhms(ohms: number): string {
  if (ohms >= 1000 && ohms % 1000 === 0) {
    return `${ohms / 1000}kΩ`;
  }
  if (ohms >= 1000) {
    return `${Number((ohms / 1000).toFixed(2))}kΩ`;
  }
  return `${ohms}Ω`;
}

export function supplyTypeLabel(
  supplyType: "regulated-5v" | "battery-6xaa" | "battery-9v" | "other",
): string {
  switch (supplyType) {
    case "regulated-5v":
      return "独立稳压约 5V 电源";
    case "battery-6xaa":
      return "6xAA 电池盒";
    case "battery-9v":
      return "9V 方块电池";
    case "other":
      return "其他非稳压电源";
  }
}
