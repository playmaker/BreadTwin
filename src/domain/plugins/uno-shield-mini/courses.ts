import { DFR0100_BOARD_ID, DFR0100_UNO_SHIELD } from "./profile";
import { getNodeById } from "../nodeLookup";
import type { CourseRuleContext } from "../../rules/types";
import {
  componentId,
  courseId,
  nodeId,
  wireId,
  type BoardProfile,
  type ButtonComponent,
  type BuzzerComponent,
  type CircuitDocument,
  type ComponentInstance,
  type CourseId,
  type Endpoint,
  type ExternalSupplyType,
  type LedColor,
  type LedComponent,
  type Lm35Component,
  type NodeId,
  type PhotodiodeComponent,
  type PinAttachment,
  type Point,
  type PotentiometerComponent,
  type PowerSupplyComponent,
  type ResistorComponent,
  type RgbLedComponent,
  type RgbPinRole,
  type ServoComponent,
  type Wire,
  type WireColor,
} from "../../types";

export interface CoursePinRow {
  component: string;
  pin: string;
  target: string;
  note?: string;
}

export interface CourseExperiment {
  id: CourseId;
  weekLabel: string;
  title: string;
  summary: string;
  componentsList: readonly string[];
  pinMap: readonly CoursePinRow[];
  wiringTips: readonly string[];
  ruleContext: CourseRuleContext;
  referenceCircuit: CircuitDocument;
}

function attach(board: BoardProfile, idStr: string | null, fallback?: Point): PinAttachment {
  if (idStr === null) {
    return { nodeId: null, x: fallback?.x ?? 300, y: fallback?.y ?? 250 };
  }
  const id = nodeId(idStr);
  const node = getNodeById(board, id);
  if (!node) {
    throw new Error(`Unknown board node "${idStr}" on ${board.id}`);
  }
  return { nodeId: id, x: node.x, y: node.y };
}

export function makeLed(
  id: string,
  anodeNode: string | null,
  cathodeNode: string | null,
  color: LedColor = "red",
  label?: string,
  board: BoardProfile = DFR0100_UNO_SHIELD,
): LedComponent {
  const anode = attach(board, anodeNode, { x: 260, y: 210 });
  const cathode = attach(board, cathodeNode, { x: 282, y: 210 });
  return {
    id: componentId(id),
    type: "led",
    x: anode.x,
    y: anode.y,
    rotation: 0,
    ...(label ? { label } : {}),
    pins: { anode, cathode },
    props: { color },
  };
}

export function makeResistor(
  id: string,
  aNode: string | null,
  bNode: string | null,
  ohms = 220,
  label?: string,
  board: BoardProfile = DFR0100_UNO_SHIELD,
): ResistorComponent {
  const a = attach(board, aNode, { x: 260, y: 250 });
  const b = attach(board, bNode, { x: 326, y: 250 });
  return {
    id: componentId(id),
    type: "resistor",
    x: a.x,
    y: a.y,
    rotation: 0,
    ...(label ? { label } : {}),
    pins: { a, b },
    props: { ohms },
  };
}

export function makeButton(
  id: string,
  a1Node: string,
  a2Node: string,
  b1Node: string,
  b2Node: string,
  label?: string,
  board: BoardProfile = DFR0100_UNO_SHIELD,
): ButtonComponent {
  const a1 = attach(board, a1Node);
  const a2 = attach(board, a2Node);
  const b1 = attach(board, b1Node);
  const b2 = attach(board, b2Node);
  return {
    id: componentId(id),
    type: "button",
    x: a1.x,
    y: a1.y,
    rotation: 0,
    ...(label ? { label } : {}),
    pins: { a1, a2, b1, b2 },
    props: {},
  };
}

export function makeRgbLed(
  id: string,
  p1Node: string,
  p2Node: string,
  p3Node: string,
  p4Node: string,
  pinOrder: [RgbPinRole, RgbPinRole, RgbPinRole, RgbPinRole] = ["R", "GND", "G", "B"],
  label?: string,
  board: BoardProfile = DFR0100_UNO_SHIELD,
): RgbLedComponent {
  const p1 = attach(board, p1Node);
  const p2 = attach(board, p2Node);
  const p3 = attach(board, p3Node);
  const p4 = attach(board, p4Node);
  return {
    id: componentId(id),
    type: "rgb-led",
    x: p1.x,
    y: p1.y,
    rotation: 0,
    ...(label ? { label } : {}),
    pins: { p1, p2, p3, p4 },
    props: { pinOrder },
  };
}

export function makeBuzzer(
  id: string,
  posNode: string,
  negNode: string,
  label?: string,
  board: BoardProfile = DFR0100_UNO_SHIELD,
): BuzzerComponent {
  const pos = attach(board, posNode);
  const neg = attach(board, negNode);
  return {
    id: componentId(id),
    type: "buzzer",
    x: pos.x,
    y: pos.y,
    rotation: 0,
    ...(label ? { label } : {}),
    pins: { pos, neg },
    props: {},
  };
}

export function makePhotodiode(
  id: string,
  anodeNode: string,
  cathodeNode: string,
  label?: string,
  board: BoardProfile = DFR0100_UNO_SHIELD,
): PhotodiodeComponent {
  const anode = attach(board, anodeNode);
  const cathode = attach(board, cathodeNode);
  return {
    id: componentId(id),
    type: "photodiode",
    x: anode.x,
    y: anode.y,
    rotation: 0,
    ...(label ? { label } : {}),
    pins: { anode, cathode },
    props: {},
  };
}

export function makeLm35(
  id: string,
  leftNode: string,
  midNode: string,
  rightNode: string,
  facing: "front" | "back" = "front",
  label?: string,
  board: BoardProfile = DFR0100_UNO_SHIELD,
): Lm35Component {
  const left = attach(board, leftNode);
  const mid = attach(board, midNode);
  const right = attach(board, rightNode);
  return {
    id: componentId(id),
    type: "lm35",
    x: left.x,
    y: left.y,
    rotation: 0,
    ...(label ? { label } : {}),
    pins: { left, mid, right },
    props: { facing },
  };
}

export function makePotentiometer(
  id: string,
  leftNode: string,
  wiperNode: string,
  rightNode: string,
  ohms = 10000,
  label?: string,
  board: BoardProfile = DFR0100_UNO_SHIELD,
): PotentiometerComponent {
  const left = attach(board, leftNode);
  const wiper = attach(board, wiperNode);
  const right = attach(board, rightNode);
  return {
    id: componentId(id),
    type: "potentiometer",
    x: left.x,
    y: left.y,
    rotation: 0,
    ...(label ? { label } : {}),
    pins: { left, wiper, right },
    props: { ohms },
  };
}

export function makeServo(
  id: string,
  x = 850,
  y = 140,
  label?: string,
): ServoComponent {
  return {
    id: componentId(id),
    type: "servo",
    x,
    y,
    rotation: 0,
    ...(label ? { label } : {}),
    pins: {},
    terminals: {
      gnd: { x, y: y + 20, maxConnections: 1, label: "棕/黑线 (地)" },
      vcc: { x, y: y + 42, maxConnections: 1, label: "红线 (电源 +)" },
      signal: { x, y: y + 64, maxConnections: 1, label: "橙/黄线 (信号)" },
    },
    props: {
      wireColors: { vcc: "red", gnd: "brown", signal: "orange" },
      pinOrder: ["gnd", "vcc", "signal"],
    },
  };
}

export function makePowerSupply(
  id: string,
  supplyType: ExternalSupplyType = "regulated-5v",
  x = 850,
  y = 360,
  label?: string,
): PowerSupplyComponent {
  const voltageLabel =
    supplyType === "regulated-5v"
      ? "5V 2A 稳压"
      : supplyType === "battery-6xaa"
        ? "6xAA (约 9V)"
        : supplyType === "battery-9v"
          ? "9V 方块电池"
          : "其他电源";
  return {
    id: componentId(id),
    type: "power-supply",
    x,
    y,
    rotation: 0,
    ...(label ? { label } : {}),
    pins: {},
    terminals: {
      pos: { x, y: y + 24, maxConnections: Number.POSITIVE_INFINITY, label: "正极 (+)" },
      neg: { x, y: y + 56, maxConnections: Number.POSITIVE_INFINITY, label: "负极 (-)" },
    },
    props: { supplyType, voltageLabel },
  };
}

export function boardEp(idStr: string): Endpoint {
  return { kind: "board-node", nodeId: nodeId(idStr) };
}

export function termEp(compIdStr: string, pinKey: string): Endpoint {
  return { kind: "terminal", componentId: componentId(compIdStr), pinKey };
}

export function makeWire(
  id: string,
  from: Endpoint,
  to: Endpoint,
  color: WireColor,
  controlPoints: Point[] = [],
  label?: string,
): Wire {
  return {
    id: wireId(id),
    from,
    to,
    color,
    controlPoints,
    ...(label ? { label } : {}),
  };
}

function doc(
  cId: string,
  components: ComponentInstance[],
  wires: Wire[],
): CircuitDocument {
  return {
    schemaVersion: 1,
    layoutId: DFR0100_BOARD_ID,
    selectedCourseId: courseId(cId),
    components,
    wires,
  };
}

const week3LedId = courseId("week-3-4-led-blink");
const week5TrafficId = courseId("week-5-traffic-light");
const week6BreathingId = courseId("week-6-breathing-led");
const week6RgbId = courseId("week-6-rgb-led");
const week7AlarmId = courseId("week-7-buzzer-alarm");
const week7PhotoId = courseId("week-7-light-lamp");
const week8TempId = courseId("week-8-temp-alarm");
const week9ServoBasicId = courseId("week-9-servo-basic");
const week9ServoPotId = courseId("week-9-servo-pot");

export const DFR0100_COURSES: readonly CourseExperiment[] = [
  {
    id: week3LedId,
    weekLabel: "第 3–4 周",
    title: "LED 闪烁 / S.O.S. 求救信号",
    summary: "用 UNO 数字脚 13 经 220Ω 限流电阻点亮一只 5mm LED，短脚回到 GND。",
    componentsList: ["5mm 红色 LED × 1", "220Ω 电阻 × 1（红红棕金）", "杜邦线 × 2"],
    pinMap: [
      { component: "红色 LED 长脚（+）", pin: "经 220Ω 电阻", target: "数字脚 13", note: "电阻防过流" },
      { component: "红色 LED 短脚（-）", pin: "负极", target: "GND", note: "黑色导线" },
    ],
    wiringTips: [
      "电阻两脚必须插在不同列，不要插在同一排 5 个相通孔里。",
      "确认 LED 长脚（+）朝向电阻与数字脚 13，短脚（-）接 GND。",
    ],
    ruleContext: {
      id: week3LedId,
      title: "LED 闪烁 / S.O.S.",
      expectedPins: { ledPins: ["13"] },
    },
    referenceCircuit: doc(
      week3LedId,
      [
        makeResistor("r1", "bb:c4:t3", "bb:c7:t3", 220, "限流电阻"),
        makeLed("led1", "bb:c7:t2", "bb:c8:t2", "red", "信号灯"),
      ],
      [
        makeWire("w1", boardEp("uno:D13"), boardEp("bb:c4:t1"), "green"),
        makeWire("w2", boardEp("bb:c8:t4"), boardEp("shield:GND_1"), "black"),
      ],
    ),
  },
  {
    id: week5TrafficId,
    weekLabel: "第 5 周",
    title: "互动交通信号灯",
    summary: "车道红/黄/绿灯（12/11/10）与行人红/绿灯（8/7）配合跨凹槽轻触按钮（脚 9 + 220Ω 下拉）。",
    componentsList: [
      "5mm LED × 5（车绿、车黄、车红、行人红、行人绿）",
      "220Ω 电阻 × 6（5 只限流 + 1 只按钮下拉）",
      "四脚轻触按钮 × 1",
      "杜邦线若干",
    ],
    pinMap: [
      { component: "车道绿灯", pin: "经 220Ω", target: "数字脚 10" },
      { component: "车道黄灯", pin: "经 220Ω", target: "数字脚 11" },
      { component: "车道红灯", pin: "经 220Ω", target: "数字脚 12" },
      { component: "行人红灯", pin: "经 220Ω", target: "数字脚 8" },
      { component: "行人绿灯", pin: "经 220Ω", target: "数字脚 7" },
      { component: "轻触按钮", pin: "跨凹槽", target: "一侧 5V，另一侧数字脚 9 + 220Ω 下拉到 GND" },
    ],
    wiringTips: [
      "每只 LED 各自串联一只 220Ω 电阻，不要共用一只。",
      "四脚按钮必须横跨面包板中间凹槽，且脚 9 接 220Ω 下拉到 GND 避免乱触发。",
    ],
    ruleContext: {
      id: week5TrafficId,
      title: "互动交通信号灯",
      expectedPins: { ledPins: ["10", "11", "12", "8", "7"], buttonPins: ["9"] },
    },
    referenceCircuit: doc(
      week5TrafficId,
      [
        makeResistor("r-cg", "bb:c1:t3", "bb:c1:b1", 220, "车绿电阻"),
        makeLed("led-cg", "bb:c1:b2", "bb:c2:b2", "green", "车绿"),
        makeResistor("r-cy", "bb:c3:t3", "bb:c3:b1", 220, "车黄电阻"),
        makeLed("led-cy", "bb:c3:b2", "bb:c4:b2", "yellow", "车黄"),
        makeResistor("r-cr", "bb:c5:t3", "bb:c5:b1", 220, "车红电阻"),
        makeLed("led-cr", "bb:c5:b2", "bb:c6:b2", "red", "车红"),
        makeResistor("r-pr", "bb:c7:t3", "bb:c7:b1", 220, "人红电阻"),
        makeLed("led-pr", "bb:c7:b2", "bb:c8:b2", "red", "人红"),
        makeResistor("r-pg", "bb:c9:t3", "bb:c9:b1", 220, "人绿电阻"),
        makeLed("led-pg", "bb:c9:b2", "bb:c10:b2", "green", "人绿"),
        makeButton("btn1", "bb:c13:t5", "bb:c15:t5", "bb:c13:b1", "bb:c15:b1", "过街按钮"),
        makeResistor("r-btn", "bb:c15:b2", "bb:c17:b2", 220, "下拉电阻"),
      ],
      [
        makeWire("w-cg", boardEp("uno:D10"), boardEp("bb:c1:t1"), "green"),
        makeWire("w-cy", boardEp("uno:D11"), boardEp("bb:c3:t1"), "green"),
        makeWire("w-cr", boardEp("uno:D12"), boardEp("bb:c5:t1"), "green"),
        makeWire("w-pr", boardEp("uno:D8"), boardEp("bb:c7:t1"), "green"),
        makeWire("w-pg", boardEp("uno:D7"), boardEp("bb:c9:t1"), "green"),
        makeWire("w-g1", boardEp("bb:c2:b4"), boardEp("bb:c4:b4"), "black"),
        makeWire("w-g2", boardEp("bb:c4:b5"), boardEp("bb:c6:b5"), "black"),
        makeWire("w-g3", boardEp("bb:c6:b4"), boardEp("bb:c8:b4"), "black"),
        makeWire("w-g4", boardEp("bb:c8:b5"), boardEp("bb:c10:b5"), "black"),
        makeWire("w-g5", boardEp("bb:c10:b4"), boardEp("shield:GND_1"), "black"),
        makeWire("w-b5v", boardEp("shield:5V_1"), boardEp("bb:c13:t2"), "red"),
        makeWire("w-bd9", boardEp("uno:D9"), boardEp("bb:c13:b4"), "green"),
        makeWire("w-bgnd", boardEp("bb:c17:b4"), boardEp("shield:GND_2"), "black"),
      ],
    ),
  },
  {
    id: week6BreathingId,
    weekLabel: "第 6 周",
    title: "PWM 呼吸灯",
    summary: "用带 ~ 标记的 PWM 数字脚 10 经 220Ω 电阻驱动 LED 实现明暗渐变。",
    componentsList: ["5mm 绿色 LED × 1", "220Ω 电阻 × 1", "杜邦线 × 2"],
    pinMap: [
      { component: "LED 长脚（+）", pin: "经 220Ω 电阻", target: "数字脚 10 (~PWM)" },
      { component: "LED 短脚（-）", pin: "负极", target: "GND" },
    ],
    wiringTips: ["必须接到带 ~ 标记的 PWM 脚（课程用 10），否则无法平滑呼吸渐变。"],
    ruleContext: {
      id: week6BreathingId,
      title: "呼吸灯",
      requiresPwmPins: true,
      expectedPins: { ledPins: ["10"] },
    },
    referenceCircuit: doc(
      week6BreathingId,
      [
        makeResistor("r1", "bb:c6:t3", "bb:c9:t3", 220, "限流电阻"),
        makeLed("led1", "bb:c9:t2", "bb:c10:t2", "green", "呼吸灯"),
      ],
      [
        makeWire("w1", boardEp("uno:D10"), boardEp("bb:c6:t1"), "green"),
        makeWire("w2", boardEp("bb:c10:t4"), boardEp("shield:GND_1"), "black"),
      ],
    ),
  },
  {
    id: week6RgbId,
    weekLabel: "第 6 周",
    title: "炫彩 RGB 灯（共阴）",
    summary: "共阴 RGB 公共脚接 GND，R / G / B 分别经 220Ω 电阻接 PWM 脚 9、10、11。",
    componentsList: ["共阴 RGB LED × 1", "220Ω 电阻 × 3", "杜邦线 × 4"],
    pinMap: [
      { component: "RGB 公共阴极（最长脚）", pin: "GND", target: "GND" },
      { component: "RGB 红通道（R）", pin: "经 220Ω", target: "数字脚 9 (~PWM)" },
      { component: "RGB 绿通道（G）", pin: "经 220Ω", target: "数字脚 10 (~PWM)" },
      { component: "RGB 蓝通道（B）", pin: "经 220Ω", target: "数字脚 11 (~PWM)" },
    ],
    wiringTips: [
      "默认脚序为 R、GND（最长脚）、G、B；若实物不同可在右侧属性里切换。",
      "R、G、B 必须各自串一只 220Ω 电阻。",
    ],
    ruleContext: {
      id: week6RgbId,
      title: "炫彩 RGB",
      requiresPwmPins: true,
      expectedPins: { rgbPins: { R: "9", G: "10", B: "11" } },
    },
    referenceCircuit: doc(
      week6RgbId,
      [
        makeRgbLed("rgb1", "bb:c7:b1", "bb:c8:b1", "bb:c9:b1", "bb:c10:b1", ["R", "GND", "G", "B"], "共阴 RGB"),
        makeResistor("r-r", "bb:c7:t4", "bb:c7:b2", 220, "R 电阻"),
        makeResistor("r-g", "bb:c9:t4", "bb:c9:b2", 220, "G 电阻"),
        makeResistor("r-b", "bb:c10:t4", "bb:c10:b2", 220, "B 电阻"),
      ],
      [
        makeWire("w-r", boardEp("uno:D9"), boardEp("bb:c7:t1"), "green"),
        makeWire("w-g", boardEp("uno:D10"), boardEp("bb:c9:t1"), "green"),
        makeWire("w-b", boardEp("uno:D11"), boardEp("bb:c10:t1"), "green"),
        makeWire("w-gnd", boardEp("bb:c8:b4"), boardEp("shield:GND_1"), "black"),
      ],
    ),
  },
  {
    id: week7AlarmId,
    weekLabel: "第 7 周",
    title: "无源蜂鸣器报警器",
    summary: "无源蜂鸣器标 + 脚接数字脚 8，另一脚接 GND。",
    componentsList: ["无源蜂鸣器 × 1", "杜邦线 × 2"],
    pinMap: [
      { component: "蜂鸣器标 + 脚", pin: "+", target: "数字脚 8" },
      { component: "蜂鸣器另一脚", pin: "-", target: "GND" },
    ],
    wiringTips: ["注意看蜂鸣器顶盖上的 + 标记，不要和 GND 接反。"],
    ruleContext: {
      id: week7AlarmId,
      title: "报警器",
      expectedPins: { buzzerPins: ["8"] },
    },
    referenceCircuit: doc(
      week7AlarmId,
      [makeBuzzer("buz1", "bb:c7:t3", "bb:c9:t3", "无源蜂鸣器")],
      [
        makeWire("w1", boardEp("uno:D8"), boardEp("bb:c7:t1"), "green"),
        makeWire("w2", boardEp("bb:c9:t4"), boardEp("shield:GND_1"), "black"),
      ],
    ),
  },
  {
    id: week7PhotoId,
    weekLabel: "第 7 周",
    title: "自动感光灯",
    summary: "5V 经 10kΩ 电阻与光敏二极管组成分压并接入 A0，光线暗时由脚 13 点亮 LED。",
    componentsList: [
      "光敏二极管 × 1",
      "10kΩ 电阻 × 1（棕黑橙金）",
      "5mm LED × 1",
      "220Ω 电阻 × 1（红红棕金）",
      "杜邦线 × 5",
    ],
    pinMap: [
      { component: "10kΩ 电阻一端", pin: "上拉端", target: "5V" },
      { component: "分压节点（10kΩ 另一端 + 光敏长脚 +）", pin: "分压输出", target: "模拟口 A0" },
      { component: "光敏二极管短脚（-）", pin: "负极", target: "GND" },
      { component: "LED 长脚（+）", pin: "经 220Ω", target: "数字脚 13" },
      { component: "LED 短脚（-）", pin: "负极", target: "GND" },
    ],
    wiringTips: [
      "分压电阻是 10kΩ（棕黑橙金），LED 限流电阻是 220Ω（红红棕金），注意色环不要拿混。",
      "光敏二极管长脚（+）接 A0 分压点，短脚（-）接 GND。",
    ],
    ruleContext: {
      id: week7PhotoId,
      title: "感光灯",
      expectedPins: { photodiodeAnalogPins: ["A0"], ledPins: ["13"] },
    },
    referenceCircuit: doc(
      week7PhotoId,
      [
        makeResistor("r-photo", "bb:c10:b2", "bb:c13:b2", 10000, "10kΩ 分压"),
        makePhotodiode("pd1", "bb:c10:b3", "bb:c8:b3", "光敏二极管"),
        makeResistor("r-led", "bb:c3:t3", "bb:c6:t3", 220, "220Ω 限流"),
        makeLed("led1", "bb:c6:t2", "bb:c7:t2", "yellow", "夜灯 LED"),
      ],
      [
        makeWire("w-5v", boardEp("shield:5V_1"), boardEp("bb:c13:b1"), "red"),
        makeWire("w-a0", boardEp("uno:A0"), boardEp("bb:c10:b5"), "blue"),
        makeWire("w-pgnd", boardEp("bb:c8:b5"), boardEp("shield:GND_1"), "black"),
        makeWire("w-d13", boardEp("uno:D13"), boardEp("bb:c3:t1"), "green"),
        makeWire("w-lgnd", boardEp("bb:c7:t4"), boardEp("shield:GND_2"), "black"),
      ],
    ),
  },
  {
    id: week8TempId,
    weekLabel: "第 8 周",
    title: "LM35 温度报警器",
    summary: "LM35 字样面朝自己，从左到右依次接 5V、A0、GND，搭配数字脚 8 无源蜂鸣器报警。",
    componentsList: ["LM35 温度传感器 × 1", "无源蜂鸣器 × 1", "杜邦线 × 5"],
    pinMap: [
      { component: "LM35 左脚（字样朝前）", pin: "VCC", target: "5V" },
      { component: "LM35 中间脚", pin: "Vout", target: "模拟口 A0" },
      { component: "LM35 右脚", pin: "GND", target: "GND" },
      { component: "蜂鸣器标 + 脚", pin: "+", target: "数字脚 8" },
      { component: "蜂鸣器另一脚", pin: "-", target: "GND" },
    ],
    wiringTips: [
      "通电前务必核对 LM35 字样面朝自己：左 5V、中 A0、右 GND。5V 和 GND 接反容易发烫。",
    ],
    ruleContext: {
      id: week8TempId,
      title: "温度报警",
      expectedPins: { lm35AnalogPins: ["A0"], buzzerPins: ["8"] },
    },
    referenceCircuit: doc(
      week8TempId,
      [
        makeLm35("lm1", "bb:c11:b2", "bb:c12:b2", "bb:c13:b2", "front", "LM35"),
        makeBuzzer("buz1", "bb:c5:t3", "bb:c7:t3", "报警蜂鸣器"),
      ],
      [
        makeWire("w-5v", boardEp("shield:5V_1"), boardEp("bb:c11:b1"), "red"),
        makeWire("w-a0", boardEp("uno:A0"), boardEp("bb:c12:b5"), "blue"),
        makeWire("w-lgnd", boardEp("bb:c13:b5"), boardEp("shield:GND_1"), "black"),
        makeWire("w-d8", boardEp("uno:D8"), boardEp("bb:c5:t1"), "green"),
        makeWire("w-bgnd", boardEp("bb:c7:t4"), boardEp("shield:GND_2"), "black"),
      ],
    ),
  },
  {
    id: week9ServoBasicId,
    weekLabel: "第 9 周（第 1 次）",
    title: "舵机初动（独立稳压 5V 供电）",
    summary: "9G 舵机由板外独立稳压约 5V 电源供电，与 UNO 仅共地，信号线接数字脚 9。",
    componentsList: ["9G 微型舵机 × 1", "独立稳压约 5V 电源 × 1（建议 ≥ 2A）", "杜邦线 × 4"],
    pinMap: [
      { component: "舵机红线（电源 +）", pin: "VCC", target: "外接稳压 5V 正极（+）", note: "禁止接板载 5V" },
      { component: "舵机棕/黑线（地）", pin: "GND", target: "外接稳压 5V 负极（-）" },
      { component: "外接电源负极（-）", pin: "共地线", target: "扩展板 GND", note: "两路只共地" },
      { component: "舵机黄/橙线（信号）", pin: "Signal", target: "数字脚 9 (~PWM)" },
    ],
    wiringTips: [
      "UNO 只由电脑 USB 供电，舵机必须用独立稳压约 5V 电源供电，禁止接板载 5V、VIN 或 6xAA 电池盒。",
      "外接电源负极与 UNO GND 必须连在一起（共地），但正极绝不能和 UNO 5V 相连。",
    ],
    ruleContext: {
      id: week9ServoBasicId,
      title: "舵机初动",
      expectedPins: { servoPins: ["9"] },
    },
    referenceCircuit: doc(
      week9ServoBasicId,
      [
        makeServo("servo1", 860, 165, "9G 舵机"),
        makePowerSupply("psu1", "regulated-5v", 860, 385, "独立稳压 5V"),
      ],
      [
        makeWire("w-vcc", termEp("servo1", "vcc"), termEp("psu1", "pos"), "red", [{ x: 825, y: 295 }]),
        makeWire("w-sgnd", termEp("servo1", "gnd"), termEp("psu1", "neg"), "brown", [{ x: 810, y: 315 }]),
        makeWire("w-cgnd", termEp("psu1", "neg"), boardEp("shield:GND_3"), "black"),
        makeWire("w-sig", termEp("servo1", "signal"), boardEp("uno:D9"), "orange", [{ x: 640, y: 170 }]),
      ],
    ),
  },
  {
    id: week9ServoPotId,
    weekLabel: "第 9 周（第 2 次）",
    title: "电位器可控舵机",
    summary: "在舵机独立稳压 5V 供电的基础上，加入 10kΩ 电位器（两端接 UNO 5V/GND，中间脚接 A0）。",
    componentsList: [
      "9G 微型舵机 × 1",
      "独立稳压约 5V 电源 × 1",
      "10kΩ 旋转电位器 × 1",
      "杜邦线 × 7",
    ],
    pinMap: [
      { component: "舵机红/棕/橙", pin: "三线", target: "独立稳压 5V + / 共地 - / 数字脚 9" },
      { component: "电位器左右两端", pin: "电源与地", target: "UNO 5V 与 GND", note: "电流极小可接板载 5V" },
      { component: "电位器中间脚", pin: "滑动端", target: "模拟口 A0" },
    ],
    wiringTips: [
      "电位器电流很小，两端可以直接接 UNO 5V 与 GND；舵机红线仍必须接板外独立稳压约 5V 电源。",
    ],
    ruleContext: {
      id: week9ServoPotId,
      title: "可控舵机",
      expectedPins: { servoPins: ["9"], potentiometerAnalogPins: ["A0"] },
    },
    referenceCircuit: doc(
      week9ServoPotId,
      [
        makeServo("servo1", 860, 165, "9G 舵机"),
        makePowerSupply("psu1", "regulated-5v", 860, 385, "独立稳压 5V"),
        makePotentiometer("pot1", "bb:c8:b2", "bb:c9:b2", "bb:c10:b2", 10000, "10kΩ 电位器"),
      ],
      [
        makeWire("w-vcc", termEp("servo1", "vcc"), termEp("psu1", "pos"), "red", [{ x: 825, y: 295 }]),
        makeWire("w-sgnd", termEp("servo1", "gnd"), termEp("psu1", "neg"), "brown", [{ x: 810, y: 315 }]),
        makeWire("w-cgnd", termEp("psu1", "neg"), boardEp("shield:GND_3"), "black"),
        makeWire("w-sig", termEp("servo1", "signal"), boardEp("uno:D9"), "orange", [{ x: 640, y: 170 }]),
        makeWire("w-p5v", boardEp("shield:5V_1"), boardEp("bb:c8:b1"), "red"),
        makeWire("w-pa0", boardEp("uno:A0"), boardEp("bb:c9:b5"), "blue"),
        makeWire("w-pgnd", boardEp("bb:c10:b5"), boardEp("shield:GND_1"), "black"),
      ],
    ),
  },
];

export function getCourseById(id: CourseId | null | undefined): CourseExperiment | undefined {
  if (!id) return undefined;
  return DFR0100_COURSES.find((c) => c.id === id);
}
