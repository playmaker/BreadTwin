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

export const MICROBIT_MBT0009_BOARD_ID: BoardId = boardId("microbit-v2-mbt0009");

const PINS_IN_ORDER = [
  "P3", "P0", "P4", "P5", "P6", "P7", "P1", "P8", "P9", "P10",
  "P11", "P12", "P2", "P13", "P14", "P15", "P16", "P19", "P20",
] as const;

const DISPLAY_SHARED = new Set(["P3", "P4", "P6", "P7", "P10"]);
const BUTTON_A = new Set(["P5"]);
const BUTTON_B = new Set(["P11"]);
const RESERVED = new Set(["P12"]);
const NFC = new Set(["P8", "P9"]);
const BIG_PAD = new Set(["P0", "P1", "P2"]);

function pinSignals(name: string): SignalKind[] {
  const sigs: SignalKind[] = ["gpio", "analog", "pwm"];
  if (DISPLAY_SHARED.has(name)) sigs.push("shared-display");
  if (BUTTON_A.has(name) || BUTTON_B.has(name)) sigs.push("shared-button");
  if (RESERVED.has(name)) sigs.push("reserved");
  if (NFC.has(name)) sigs.push("nfc");
  return sigs;
}

function padName(name: string): string {
  return BIG_PAD.has(name) ? "（大焊盘）" : "";
}

const HEADER_X0 = 300;
const HEADER_PITCH = 28;
const HEADER_Y = 112;
const POWER_HEADER_Y = 170;

const signalPins: BoardNode[] = PINS_IN_ORDER.map((name, idx) => ({
  id: nodeId(`mbt:${name}`),
  kind: "board-pin",
  silkscreen: name,
  displayName: `扩展板 ${name}${padName(name)}`,
  x: HEADER_X0 + idx * HEADER_PITCH,
  y: HEADER_Y,
  maxConnections: 1,
  railGroupId: `pin:${name}`,
  capabilities: { signals: pinSignals(name), pinNumber: name } satisfies PinCapabilities,
}));

function railPins(
  role: "logic" | "aux" | "gnd",
  silkscreen: string,
  count: number,
  x0: number,
): BoardNode[] {
  return Array.from({ length: count }, (_, i) => ({
    id: nodeId(`mbt:${silkscreen}_${i + 1}`),
    kind: "board-pin" as const,
    silkscreen,
    displayName: `扩展板 ${silkscreen} (${i + 1})`,
    x: x0 + i * HEADER_PITCH,
    y: POWER_HEADER_Y,
    maxConnections: 1,
    railGroupId: `bus:${silkscreen}`,
    capabilities: { power: role } satisfies PinCapabilities,
  }));
}

const power5V = railPins("aux", "5V", 4, HEADER_X0 + 3 * HEADER_PITCH);
const power3V3 = railPins("logic", "3V3", 4, HEADER_X0 + 9 * HEADER_PITCH);
const powerGND = railPins("gnd", "GND", 4, HEADER_X0 + 15 * HEADER_PITCH);

const BB_X0 = 640;
const BB_Y_TOP = 230;
const BB_Y_BOT = 366;
const BB_PITCH = 20;
const BB_COLS = 30;

const breadboard = buildBreadboardNodes({
  idPrefix: "bb",
  labelPrefix: "面包板",
  originX: BB_X0,
  topOriginY: BB_Y_TOP,
  bottomOriginY: BB_Y_BOT,
  pitch: BB_PITCH,
  cols: BB_COLS,
  rowsPerHalf: 5,
  hasPowerRails: true,
  topPowerRailY: { pos: BB_Y_TOP - 3 * BB_PITCH, neg: BB_Y_TOP - 2 * BB_PITCH },
  bottomPowerRailY: { pos: BB_Y_BOT + 6 * BB_PITCH, neg: BB_Y_BOT + 7 * BB_PITCH },
  rowLabels: ["f", "g", "h", "i", "j", "e", "d", "c", "b", "a"],
});

const allNodes: readonly BoardNode[] = [...signalPins, ...power5V, ...power3V3, ...powerGND, ...breadboard];

const primitives: readonly VisualPrimitive[] = [
  { kind: "rect", id: "mbt-pcb", rect: { x: 60, y: 70, width: 1020, height: 580 }, rx: 14, fill: "#1e3a8a", stroke: "#1e293b", strokeWidth: 2 },
  { kind: "rect", id: "mbt-pcb-inner", rect: { x: 76, y: 86, width: 988, height: 548 }, rx: 10, fill: "#1d4ed8" },
  { kind: "circle", id: "hole-tl", cx: 90, cy: 100, r: 6.5, fill: "#e2e8f0", stroke: "#ca8a04", strokeWidth: 2 },
  { kind: "circle", id: "hole-tr", cx: 1050, cy: 100, r: 6.5, fill: "#e2e8f0", stroke: "#ca8a04", strokeWidth: 2 },
  { kind: "circle", id: "hole-bl", cx: 90, cy: 620, r: 6.5, fill: "#e2e8f0", stroke: "#ca8a04", strokeWidth: 2 },
  { kind: "circle", id: "hole-br", cx: 1050, cy: 620, r: 6.5, fill: "#e2e8f0", stroke: "#ca8a04", strokeWidth: 2 },
  { kind: "rect", id: "mbt-body", rect: { x: 100, y: 200, width: 170, height: 210 }, rx: 8, fill: "#0f172a", stroke: "#38bdf8", strokeWidth: 1.5 },
  { kind: "rect", id: "mbt-usb", rect: { x: 160, y: 172, width: 50, height: 32 }, rx: 4, fill: "#cbd5e1", stroke: "#64748b", strokeWidth: 1.6, label: "USB", labelFill: "#334155", labelSize: 9 },
  { kind: "led-matrix", id: "mbt-matrix", x: 138, y: 258, size: 16, gap: 5, fill: "#1e293b" },
  { kind: "rect", id: "mbt-btn-a", rect: { x: 118, y: 352, width: 44, height: 24 }, rx: 12, fill: "#ef4444", stroke: "#991b1b", strokeWidth: 1.2, label: "A", labelFill: "#ffffff", labelSize: 12 },
  { kind: "rect", id: "mbt-btn-b", rect: { x: 208, y: 352, width: 44, height: 24 }, rx: 12, fill: "#ef4444", stroke: "#991b1b", strokeWidth: 1.2, label: "B", labelFill: "#ffffff", labelSize: 12 },
  { kind: "text", id: "mbt-title", text: "micro:bit V2", x: 185, y: 435, size: 11, anchor: "middle", color: "#e2e8f0", weight: "bold" },
  { kind: "rect", id: "shield-btn-a", rect: { x: 100, y: 470, width: 64, height: 64 }, rx: 8, fill: "#fde047", stroke: "#a16207", strokeWidth: 1.5, label: "A", labelFill: "#422006", labelSize: 16 },
  { kind: "rect", id: "shield-btn-b", rect: { x: 206, y: 470, width: 64, height: 64 }, rx: 8, fill: "#60a5fa", stroke: "#1e3a8a", strokeWidth: 1.5, label: "B", labelFill: "#0f172a", labelSize: 16 },
  { kind: "circle", id: "pwr-led", cx: 130, cy: 575, r: 4, fill: "#22c55e" },
  { kind: "text", id: "pwr-label", text: "PWR", x: 142, y: 579, size: 9, anchor: "start", color: "#cbd5e1" },
  { kind: "rect", id: "pwr-sw", rect: { x: 206, y: 560, width: 40, height: 20 }, rx: 4, fill: "#cbd5e1", stroke: "#475569", strokeWidth: 1.2, label: "开关", labelFill: "#0f172a", labelSize: 9 },
  { kind: "text", id: "shield-title", text: "micro:Breadboard (MBT0009)", x: 640, y: 140, size: 11, anchor: "start", color: "#e2e8f0", weight: "bold" },
];

export const MICROBIT_MBT0009: BoardProfile = {
  id: MICROBIT_MBT0009_BOARD_ID,
  name: "micro:bit V2 + MBT0009 扩展板 + 400 孔面包板",
  shortName: "micro:bit V2 · MBT0009",
  description:
    "micro:bit V2 搭配 DFRobot micro:Breadboard（MBT0009）扩展板与自带 30 列中型面包板（400 孔，带电源轨）。逻辑电平 3.3V。",
  logicVoltage: 3.3,
  auxVoltage: 5,
  controllerName: "micro:bit",
  shieldName: "扩展板",
  powerNames: { logic: "3V3", aux: "5V", gnd: "GND" },
  viewport: { width: 1240, height: 720 },
  nodes: allNodes,
  visual: {
    primitives,
    headerBanks: [
      { id: "bank-signals", label: "micro:bit 引脚（P0 P1 P2 为大焊盘引出）", rect: { x: HEADER_X0 - 14, y: HEADER_Y - 14, width: 19 * HEADER_PITCH + 2, height: 28, rx: 4 }, color: "black", orientation: "horizontal", labelPosition: "top" },
      { id: "bank-5v", label: "5V", rect: { x: HEADER_X0 + 3 * HEADER_PITCH - 14, y: POWER_HEADER_Y - 14, width: 4 * HEADER_PITCH + 2, height: 28, rx: 4 }, color: "green", orientation: "horizontal", labelPosition: "bottom" },
      { id: "bank-3v3", label: "3V3", rect: { x: HEADER_X0 + 9 * HEADER_PITCH - 14, y: POWER_HEADER_Y - 14, width: 4 * HEADER_PITCH + 2, height: 28, rx: 4 }, color: "red", orientation: "horizontal", labelPosition: "bottom" },
      { id: "bank-gnd", label: "GND", rect: { x: HEADER_X0 + 15 * HEADER_PITCH - 14, y: POWER_HEADER_Y - 14, width: 4 * HEADER_PITCH + 2, height: 28, rx: 4 }, color: "black", orientation: "horizontal", labelPosition: "bottom" },
    ],
    breadboard: {
      body: { x: BB_X0 - 26, y: BB_Y_TOP - 4 * BB_PITCH - 10, width: (BB_COLS - 1) * BB_PITCH + 52, height: 14 * BB_PITCH + 30, rx: 8 },
      trench: { x: BB_X0 - 26, y: BB_Y_TOP + 5 * BB_PITCH - 2, width: (BB_COLS - 1) * BB_PITCH + 52, height: 16, rx: 3 },
      columnLabelsY: { top: BB_Y_TOP - BB_PITCH - 2, bottom: BB_Y_BOT + 5 * BB_PITCH + 14 },
      rowLabelsX: BB_X0 - 18,
      powerRailLines: [
        { kind: "pos", x1: BB_X0 - 10, y1: BB_Y_TOP - 3 * BB_PITCH, x2: BB_X0 + (BB_COLS - 1) * BB_PITCH + 10, y2: BB_Y_TOP - 3 * BB_PITCH },
        { kind: "neg", x1: BB_X0 - 10, y1: BB_Y_TOP - 2 * BB_PITCH, x2: BB_X0 + (BB_COLS - 1) * BB_PITCH + 10, y2: BB_Y_TOP - 2 * BB_PITCH },
        { kind: "pos", x1: BB_X0 - 10, y1: BB_Y_BOT + 6 * BB_PITCH, x2: BB_X0 + (BB_COLS - 1) * BB_PITCH + 10, y2: BB_Y_BOT + 6 * BB_PITCH },
        { kind: "neg", x1: BB_X0 - 10, y1: BB_Y_BOT + 7 * BB_PITCH, x2: BB_X0 + (BB_COLS - 1) * BB_PITCH + 10, y2: BB_Y_BOT + 7 * BB_PITCH },
      ],
    },
    workbenchZone: {
      rect: { x: 860, y: 86, width: 204, height: 110 },
      label: "板外",
      hint: "舵机 / 外接电源",
    },
    silkscreenLabels: [
      { text: "左：micro:bit V2 + MBT0009 扩展板", x: 100, y: 640, size: 10, anchor: "start", color: "#cbd5e1" },
      { text: "右：400 孔面包板（30 列，带电源轨）", x: 640, y: 640, size: 10, anchor: "start", color: "#cbd5e1" },
    ],
  },
};
