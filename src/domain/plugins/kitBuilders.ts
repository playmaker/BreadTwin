import { getNodeById } from "./nodeLookup";
import {
  componentId,
  wireId,
  type BoardProfile,
  type ButtonComponent,
  type BuzzerComponent,
  type Endpoint,
  type ExternalSupplyType,
  type LedColor,
  type LedComponent,
  type Lm35Component,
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
  nodeId,
} from "../types";
function attach(board: BoardProfile, idStr: string | null, fallback?: Point): PinAttachment {
  if (idStr === null) return { nodeId: null, x: fallback?.x ?? 300, y: fallback?.y ?? 250 };
  const id = nodeId(idStr);
  const node = getNodeById(board, id);
  if (!node) throw new Error(`Unknown board node "${idStr}" on ${board.id}`);
  return { nodeId: id, x: node.x, y: node.y };
}

function makeLed(
  id: string,
  board: BoardProfile,
  anodeNode: string | null,
  cathodeNode: string | null,
  color: LedColor = "red",
  label?: string,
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

function makeResistor(
  id: string,
  board: BoardProfile,
  aNode: string | null,
  bNode: string | null,
  ohms = 220,
  label?: string,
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

function makeButton(
  id: string,
  board: BoardProfile,
  a1Node: string,
  a2Node: string,
  b1Node: string,
  b2Node: string,
  label?: string,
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

function makeRgbLed(
  id: string,
  board: BoardProfile,
  p1Node: string,
  p2Node: string,
  p3Node: string,
  p4Node: string,
  pinOrder: [RgbPinRole, RgbPinRole, RgbPinRole, RgbPinRole] = ["R", "GND", "G", "B"],
  label?: string,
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

function makeBuzzer(
  id: string,
  board: BoardProfile,
  posNode: string,
  negNode: string,
  label?: string,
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

function makePhotodiode(
  id: string,
  board: BoardProfile,
  anodeNode: string,
  cathodeNode: string,
  label?: string,
): import("../types").PhotodiodeComponent {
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

function makeLm35(
  id: string,
  board: BoardProfile,
  leftNode: string,
  midNode: string,
  rightNode: string,
  facing: "front" | "back" = "front",
  label?: string,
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

function makePotentiometer(
  id: string,
  board: BoardProfile,
  leftNode: string,
  wiperNode: string,
  rightNode: string,
  ohms = 10000,
  label?: string,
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



export function kit(board: BoardProfile) {
  return {
    makeLed: (id: string, a: string | null, c: string | null, color: LedColor = "red", label?: string) => makeLed(id, board, a, c, color, label),
    makeResistor: (id: string, a: string | null, b: string | null, ohms = 220, label?: string) => makeResistor(id, board, a, b, ohms, label),
    makeButton: (id: string, a1: string, a2: string, b1: string, b2: string, label?: string) => makeButton(id, board, a1, a2, b1, b2, label),
    makeRgbLed: (id: string, p1: string, p2: string, p3: string, p4: string, order: [RgbPinRole, RgbPinRole, RgbPinRole, RgbPinRole] = ["R", "GND", "G", "B"], label?: string) => makeRgbLed(id, board, p1, p2, p3, p4, order, label),
    makeBuzzer: (id: string, pos: string, neg: string, label?: string) => makeBuzzer(id, board, pos, neg, label),
    makePhotodiode: (id: string, a: string, c: string, label?: string) => makePhotodiode(id, board, a, c, label),
    makeLm35: (id: string, l: string, m: string, r: string, facing: "front" | "back" = "front", label?: string) => makeLm35(id, board, l, m, r, facing, label),
    makePotentiometer: (id: string, l: string, w: string, r: string, ohms = 10000, label?: string) => makePotentiometer(id, board, l, w, r, ohms, label),
    makeServo,
    makePowerSupply,
    makeWire,
    boardEp,
    termEp,
  };
}
