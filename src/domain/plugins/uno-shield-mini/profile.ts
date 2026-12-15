import {
  boardId,
  nodeId,
  type BoardId,
  type BoardNode,
  type BoardProfile,
  type PinCapabilities,
  type SignalKind,
  type VisualPrimitive,
} from "../../types";
import { buildBreadboardNodes } from "../breadboardBuilder";

export const DFR0100_BOARD_ID: BoardId = boardId("dfr0100-uno-shield");

interface PinSpec {
  id: string;
  silkscreen: string;
  displayName: string;
  x: number;
  y: number;
  railGroupId?: string;
  capabilities?: PinCapabilities;
}

function makeBoardPin(spec: PinSpec): BoardNode {
  return {
    id: nodeId(spec.id),
    kind: "board-pin",
    silkscreen: spec.silkscreen,
    displayName: spec.displayName,
    x: spec.x,
    y: spec.y,
    maxConnections: 1,
    railGroupId: spec.railGroupId ?? spec.id,
    ...(spec.capabilities ? { capabilities: spec.capabilities } : {}),
  };
}

const PWM_PINS = new Set([3, 5, 6, 9, 10, 11]);
const SERIAL_PINS = new Set([0, 1]);

function digitalPin(n: number, x: number, y: number): PinSpec {
  const signals: SignalKind[] = PWM_PINS.has(n) ? ["pwm", "gpio"] : ["gpio"];
  return {
    id: `uno:D${n}`,
    silkscreen: `D${n}`,
    displayName: PWM_PINS.has(n) ? `扩展板 数字 ${n} (~PWM)` : `扩展板 数字 ${n}`,
    x,
    y,
    capabilities: { signals, pinNumber: String(n) },
  };
}

const TOP_HEADER_Y = 110;
const TOP_LEFT_START_X = 170;
const TOP_RIGHT_START_X = 420;
const PITCH = 30;

const topLeftPins: PinSpec[] = [
  { id: "uno:AREF", silkscreen: "AREF", displayName: "扩展板 模拟参考 AREF", x: TOP_LEFT_START_X, y: TOP_HEADER_Y },
  {
    id: "uno:GND_TOP",
    silkscreen: "GND",
    displayName: "扩展板 GND (顶部排母)",
    x: TOP_LEFT_START_X + PITCH,
    y: TOP_HEADER_Y,
    railGroupId: "bus:GND",
    capabilities: { power: "gnd" },
  },
  ...[13, 12, 11, 10, 9, 8].map((n, i) => digitalPin(n, TOP_LEFT_START_X + (i + 2) * PITCH, TOP_HEADER_Y)),
];

const topRightPins: PinSpec[] = [7, 6, 5, 4, 3, 2, 1, 0].map((n, i) => {
  const pin = digitalPin(n, TOP_RIGHT_START_X + i * PITCH, TOP_HEADER_Y);
  return SERIAL_PINS.has(n)
    ? { ...pin, displayName: `扩展板 数字 ${n} (${n === 0 ? "RX" : "TX"} 串口)`, capabilities: { signals: ["usb-serial"], pinNumber: String(n) } }
    : pin;
});

const SHIELD_RAIL_Y_START = 275;
const SHIELD_RAIL_PITCH = 25;
const right5VPins: PinSpec[] = Array.from({ length: 5 }, (_, idx) => ({
  id: `shield:5V_${idx + 1}`,
  silkscreen: "5V",
  displayName: `扩展板 5V (右侧红排 ${idx + 1})`,
  x: 700,
  y: SHIELD_RAIL_Y_START + idx * SHIELD_RAIL_PITCH,
  railGroupId: "bus:5V",
  capabilities: { power: "logic" },
}));
const rightGndPins: PinSpec[] = Array.from({ length: 5 }, (_, idx) => ({
  id: `shield:GND_${idx + 1}`,
  silkscreen: "GND",
  displayName: `扩展板 GND (右侧黑排 ${idx + 1})`,
  x: 726,
  y: SHIELD_RAIL_Y_START + idx * SHIELD_RAIL_PITCH,
  railGroupId: "bus:GND",
  capabilities: { power: "gnd" },
}));

const BOTTOM_HEADER_Y = 550;
const BOTTOM_POWER_START_X = 200;
const BOTTOM_ANALOG_START_X = 440;
const BOTTOM_PITCH = 32;

const bottomPowerPins: PinSpec[] = [
  { id: "uno:IOREF", silkscreen: "IOREF", displayName: "扩展板 IOREF", x: BOTTOM_POWER_START_X, y: BOTTOM_HEADER_Y },
  { id: "uno:RESET", silkscreen: "RESET", displayName: "扩展板 复位 RESET", x: BOTTOM_POWER_START_X + BOTTOM_PITCH, y: BOTTOM_HEADER_Y },
  {
    id: "uno:3V3",
    silkscreen: "3.3V",
    displayName: "扩展板 3.3V",
    x: BOTTOM_POWER_START_X + 2 * BOTTOM_PITCH,
    y: BOTTOM_HEADER_Y,
    railGroupId: "bus:3V3",
    capabilities: { power: "aux" },
  },
  {
    id: "uno:5V",
    silkscreen: "5V",
    displayName: "扩展板 5V (底部电源排)",
    x: BOTTOM_POWER_START_X + 3 * BOTTOM_PITCH,
    y: BOTTOM_HEADER_Y,
    railGroupId: "bus:5V",
    capabilities: { power: "logic" },
  },
  {
    id: "uno:GND_PWR1",
    silkscreen: "GND",
    displayName: "扩展板 GND (底部电源排 1)",
    x: BOTTOM_POWER_START_X + 4 * BOTTOM_PITCH,
    y: BOTTOM_HEADER_Y,
    railGroupId: "bus:GND",
    capabilities: { power: "gnd" },
  },
  {
    id: "uno:GND_PWR2",
    silkscreen: "GND",
    displayName: "扩展板 GND (底部电源排 2)",
    x: BOTTOM_POWER_START_X + 5 * BOTTOM_PITCH,
    y: BOTTOM_HEADER_Y,
    railGroupId: "bus:GND",
    capabilities: { power: "gnd" },
  },
  {
    id: "uno:VIN",
    silkscreen: "VIN",
    displayName: "扩展板 外部输入 VIN",
    x: BOTTOM_POWER_START_X + 6 * BOTTOM_PITCH,
    y: BOTTOM_HEADER_Y,
    railGroupId: "bus:VIN",
    capabilities: { power: "aux" },
  },
];

const bottomAnalogPins: PinSpec[] = Array.from({ length: 6 }, (_, idx) => ({
  id: `uno:A${idx}`,
  silkscreen: `A${idx}`,
  displayName: `扩展板 模拟 A${idx}`,
  x: BOTTOM_ANALOG_START_X + idx * BOTTOM_PITCH,
  y: BOTTOM_HEADER_Y,
  capabilities: { signals: ["analog", "gpio"], pinNumber: `A${idx}` },
}));

const miniBreadboardNodes = buildBreadboardNodes({
  idPrefix: "bb",
  labelPrefix: "迷你面包板",
  originX: 220,
  topOriginY: 204,
  bottomOriginY: 358,
  pitch: 22,
  cols: 17,
  rowsPerHalf: 5,
  hasPowerRails: false,
});

const allNodes: readonly BoardNode[] = [
  ...topLeftPins.map(makeBoardPin),
  ...topRightPins.map(makeBoardPin),
  ...right5VPins.map(makeBoardPin),
  ...rightGndPins.map(makeBoardPin),
  ...bottomPowerPins.map(makeBoardPin),
  ...bottomAnalogPins.map(makeBoardPin),
  ...miniBreadboardNodes,
];

const primitives: readonly VisualPrimitive[] = [
  { kind: "rect", id: "uno-pcb-shadow", rect: { x: 74, y: 76, width: 700, height: 520 }, rx: 14, fill: "rgba(15, 23, 42, 0.14)" },
  { kind: "rect", id: "uno-pcb", rect: { x: 70, y: 70, width: 700, height: 520 }, rx: 14, fill: "#0e5b6e", stroke: "#083d4b", strokeWidth: 2 },
  { kind: "circle", id: "hole-tl", cx: 90, cy: 90, r: 6.5, fill: "#e2e8f0", stroke: "#ca8a04", strokeWidth: 2 },
  { kind: "circle", id: "hole-tr", cx: 750, cy: 90, r: 6.5, fill: "#e2e8f0", stroke: "#ca8a04", strokeWidth: 2 },
  { kind: "circle", id: "hole-bl", cx: 90, cy: 570, r: 6.5, fill: "#e2e8f0", stroke: "#ca8a04", strokeWidth: 2 },
  { kind: "circle", id: "hole-br", cx: 750, cy: 570, r: 6.5, fill: "#e2e8f0", stroke: "#ca8a04", strokeWidth: 2 },
  { kind: "rect", id: "usb", rect: { x: 34, y: 148, width: 56, height: 78 }, rx: 4, fill: "#cbd5e1", stroke: "#64748b", strokeWidth: 1.8, label: "USB 仅供电", labelFill: "#334155", labelSize: 8.5, labelDy: 16 },
  { kind: "rect", id: "usb-inner", rect: { x: 38, y: 158, width: 42, height: 58 }, rx: 2, fill: "#94a3b8" },
  { kind: "rect", id: "dc-jack", rect: { x: 40, y: 468, width: 56, height: 66 }, rx: 4, fill: "#1e293b", stroke: "#0f172a", strokeWidth: 1.8 },
  { kind: "circle", id: "dc-pin", cx: 52, cy: 501, r: 7, fill: "#475569" },
  { kind: "rect", id: "shield-pcb", rect: { x: 100, y: 84, width: 656, height: 492 }, rx: 10, fill: "#1b3a4b", stroke: "#38bdf8", strokeWidth: 1.5 },
  { kind: "rect", id: "reset-btn", rect: { x: 120, y: 248, width: 34, height: 34 }, rx: 5, fill: "#cbd5e1", stroke: "#475569", strokeWidth: 1.2, label: "RESET", labelFill: "#cbd5e1", labelSize: 9.5, labelDy: 44 },
  { kind: "circle", id: "reset-cap", cx: 137, cy: 265, r: 9, fill: "#ef4444", stroke: "#991b1b", strokeWidth: 1.2 },
  { kind: "circle", id: "on-led", cx: 137, cy: 328, r: 4, fill: "#22c55e" },
  { kind: "text", id: "on-label", text: "ON", x: 137, y: 342, size: 8.5, anchor: "middle", color: "#94a3b8" },
];

export const DFR0100_UNO_SHIELD: BoardProfile = {
  id: DFR0100_BOARD_ID,
  name: "DFR0100 UNO R3 + 扩展板 + 170 孔迷你面包板",
  shortName: "UNO R3 · 170孔扩展板",
  description:
    "Arduino UNO R3 搭配 DFRobot Prototype Shield 与居中 170 孔迷你面包板（17 列 × 上下各 5 行，无侧边电源轨）。",
  logicVoltage: 5,
  auxVoltage: 5,
  controllerName: "UNO",
  shieldName: "原型扩展板",
  powerNames: { logic: "5V", aux: "3.3V 或 VIN", gnd: "GND" },
  viewport: { width: 1120, height: 680 },
  nodes: allNodes,
  visual: {
    primitives,
    headerBanks: [
      {
        id: "bank-top-high",
        label: "DIGITAL (AREF / GND / D13–D8)",
        rect: { x: 154, y: 96, width: 242, height: 28, rx: 4 },
        color: "black",
        orientation: "horizontal",
        labelPosition: "top",
      },
      {
        id: "bank-top-low",
        label: "DIGITAL (D7–D0 / TX·RX)",
        rect: { x: 404, y: 96, width: 242, height: 28, rx: 4 },
        color: "black",
        orientation: "horizontal",
        labelPosition: "top",
      },
      {
        id: "bank-right-5v",
        label: "5V",
        rect: { x: 688, y: 261, width: 24, height: 128, rx: 4 },
        color: "red",
        orientation: "vertical",
        labelPosition: "top",
      },
      {
        id: "bank-right-gnd",
        label: "GND",
        rect: { x: 714, y: 261, width: 24, height: 128, rx: 4 },
        color: "black",
        orientation: "vertical",
        labelPosition: "top",
      },
      {
        id: "bank-bottom-power",
        label: "POWER",
        rect: { x: 184, y: 536, width: 224, height: 28, rx: 4 },
        color: "black",
        orientation: "horizontal",
        labelPosition: "bottom",
      },
      {
        id: "bank-bottom-analog",
        label: "ANALOG IN (A0–A5)",
        rect: { x: 424, y: 536, width: 192, height: 28, rx: 4 },
        color: "blue",
        orientation: "horizontal",
        labelPosition: "bottom",
      },
    ],
    breadboard: {
      body: { x: 196, y: 178, width: 400, height: 294, rx: 8 },
      trench: { x: 196, y: 306, width: 400, height: 38, rx: 3 },
      columnLabelsY: { top: 191, bottom: 463 },
      rowLabelsX: 206,
    },
    workbenchZone: {
      rect: { x: 800, y: 70, width: 290, height: 520, rx: 12 },
      label: "板外工作台",
      hint: "放置舵机、外部 5V 电源等外设",
    },
    silkscreenLabels: [
      { text: "DFR0100 UNO R3 + PROTOTYPE SHIELD", x: 118, y: 162, size: 11, anchor: "start", weight: "bold" },
      { text: "USB", x: 62, y: 191, size: 11, anchor: "middle", weight: "bold" },
      { text: "DC", x: 68, y: 505, size: 11, anchor: "middle", weight: "bold" },
      { text: "170 孔迷你面包板（无侧边电源轨）", x: 396, y: 492, size: 11, anchor: "middle" },
      { text: "扩展电源排", x: 713, y: 410, size: 10, anchor: "middle" },
    ],
  },
};
