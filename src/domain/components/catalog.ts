import {
  type BoardNode,
  type BoardProfile,
  type ButtonComponent,
  type BuzzerComponent,
  type ComponentId,
  type ComponentInstance,
  type ComponentType,
  type LedComponent,
  type Lm35Component,
  type PhotodiodeComponent,
  type PinAttachment,
  type Point,
  type PotentiometerComponent,
  type PowerSupplyComponent,
  type ResistorComponent,
  type RgbLedComponent,
  type RgbPinRole,
  type Rotation,
  type ServoComponent,
} from "../types";

export const MAX_BENDABLE_SPAN = 160;
const DEFAULT_SNAP_RADIUS = 12;

export type ComponentCategory =
  | "output"
  | "passive"
  | "input"
  | "sensor"
  | "actuator"
  | "power";

export interface ComponentCatalogEntry {
  type: ComponentType;
  name: string;
  shortDescription: string;
  category: ComponentCategory;
  placement: "breadboard" | "workbench";
  bendable: boolean;
  maxBendableSpan?: number;
  defaultPinOffsets: Readonly<Record<string, Point>>;
}

export const COMPONENT_CATALOG: Readonly<Record<ComponentType, ComponentCatalogEntry>> = {
  led: {
    type: "led",
    name: "LED 发光二极管",
    shortDescription: "5mm 单色 LED，长脚为阳极(+)，短脚为阴极(-)，需串联限流电阻。",
    category: "output",
    placement: "breadboard",
    bendable: true,
    maxBendableSpan: MAX_BENDABLE_SPAN,
    defaultPinOffsets: {
      anode: { x: 0, y: 0 },
      cathode: { x: 22, y: 0 },
    },
  },
  resistor: {
    type: "resistor",
    name: "碳膜电阻",
    shortDescription: "无极性限流/分压电阻，支持 4 环色环显示（常用 220Ω、10kΩ）。",
    category: "passive",
    placement: "breadboard",
    bendable: true,
    maxBendableSpan: MAX_BENDABLE_SPAN,
    defaultPinOffsets: {
      a: { x: 0, y: 0 },
      b: { x: 66, y: 0 },
    },
  },
  button: {
    type: "button",
    name: "四脚轻触按钮",
    shortDescription: "同侧两脚常通（a1-a2、b1-b2），按下后两侧导通，需跨中心凹槽插入。",
    category: "input",
    placement: "breadboard",
    bendable: false,
    defaultPinOffsets: {
      a1: { x: 0, y: 0 },
      a2: { x: 44, y: 0 },
      b1: { x: 0, y: 66 },
      b2: { x: 44, y: 66 },
    },
  },
  "rgb-led": {
    type: "rgb-led",
    name: "共阴 RGB LED",
    shortDescription: "四脚三色发光二极管，默认脚序 R / GND(最长脚) / G / B。",
    category: "output",
    placement: "breadboard",
    bendable: false,
    defaultPinOffsets: {
      p1: { x: 0, y: 0 },
      p2: { x: 22, y: 0 },
      p3: { x: 44, y: 0 },
      p4: { x: 66, y: 0 },
    },
  },
  buzzer: {
    type: "buzzer",
    name: "无源蜂鸣器",
    shortDescription: "带“+”极性标记的蜂鸣器，正极接控制引脚，负极接 GND。",
    category: "output",
    placement: "breadboard",
    bendable: true,
    maxBendableSpan: MAX_BENDABLE_SPAN,
    defaultPinOffsets: {
      pos: { x: 0, y: 0 },
      neg: { x: 44, y: 0 },
    },
  },
  photodiode: {
    type: "photodiode",
    name: "光敏二极管",
    shortDescription: "有极性感光元件（长脚阳极 + / 短脚阴极 -），常与 10kΩ 电阻组成分压。",
    category: "sensor",
    placement: "breadboard",
    bendable: true,
    maxBendableSpan: MAX_BENDABLE_SPAN,
    defaultPinOffsets: {
      anode: { x: 0, y: 0 },
      cathode: { x: 22, y: 0 },
    },
  },
  lm35: {
    type: "lm35",
    name: "LM35 温度传感器",
    shortDescription: "TO-92 封装，字样平面朝前时从左到右依次为 5V、Vout(模拟口)、GND。",
    category: "sensor",
    placement: "breadboard",
    bendable: false,
    defaultPinOffsets: {
      left: { x: 0, y: 0 },
      mid: { x: 22, y: 0 },
      right: { x: 44, y: 0 },
    },
  },
  potentiometer: {
    type: "potentiometer",
    name: "旋转电位器",
    shortDescription: "三脚可调分压器（默认 10kΩ），两端接 5V 与 GND，中间滑动端接模拟口。",
    category: "input",
    placement: "breadboard",
    bendable: false,
    defaultPinOffsets: {
      left: { x: 0, y: 0 },
      wiper: { x: 22, y: 0 },
      right: { x: 44, y: 0 },
    },
  },
  servo: {
    type: "servo",
    name: "9G 微型舵机",
    shortDescription: "板外三线舵机：红线接外接稳压 5V，棕/黑线接共地，橙/黄线接 PWM 脚。",
    category: "actuator",
    placement: "workbench",
    bendable: false,
    defaultPinOffsets: {
      gnd: { x: 0, y: 20 },
      vcc: { x: 0, y: 42 },
      signal: { x: 0, y: 64 },
    },
  },
  "power-supply": {
    type: "power-supply",
    name: "外部电源",
    shortDescription: "板外独立供电电源（默认 5V 稳压电源），用于驱动舵机等大电流负载。",
    category: "power",
    placement: "workbench",
    bendable: false,
    defaultPinOffsets: {
      pos: { x: 0, y: 24 },
      neg: { x: 0, y: 56 },
    },
  },
};

export const COMPONENT_CATALOG_LIST: readonly ComponentCatalogEntry[] =
  Object.values(COMPONENT_CATALOG);

export function getComponentCatalogEntry(
  type: ComponentType,
): ComponentCatalogEntry {
  return COMPONENT_CATALOG[type];
}

export function isBendableComponent(type: ComponentType): boolean {
  return COMPONENT_CATALOG[type].bendable;
}

export function rotateOffset(offset: Point, rotation: Rotation): Point {
  switch (rotation) {
    case 0:
      return { x: offset.x, y: offset.y };
    case 90:
      return { x: -offset.y, y: offset.x };
    case 180:
      return { x: -offset.x, y: -offset.y };
    case 270:
      return { x: offset.y, y: -offset.x };
  }
}

function findNearestBreadboardHole(
  board: BoardProfile,
  x: number,
  y: number,
  usedNodeIds: Set<string>,
): BoardNode | undefined {
  let bestNode: BoardNode | undefined;
  let bestDistSq = DEFAULT_SNAP_RADIUS * DEFAULT_SNAP_RADIUS;

  for (const node of board.nodes) {
    if (node.kind !== "breadboard-hole") continue;
    if (usedNodeIds.has(node.id)) continue;
    const dx = node.x - x;
    const dy = node.y - y;
    const distSq = dx * dx + dy * dy;
    if (distSq <= bestDistSq) {
      bestDistSq = distSq;
      bestNode = node;
    }
  }

  return bestNode;
}

function makePinAttachment(
  x: number,
  y: number,
  board: BoardProfile | undefined,
  usedNodeIds: Set<string>,
): PinAttachment {
  if (board) {
    const hole = findNearestBreadboardHole(board, x, y, usedNodeIds);
    if (hole) {
      usedNodeIds.add(hole.id);
      return { nodeId: hole.id, x: hole.x, y: hole.y };
    }
  }
  return { nodeId: null, x, y };
}

/**
 * Creates a typed ComponentInstance at canvas coordinates (x, y) with rotation 0.
 * For breadboard components, pins automatically snap to nearby breadboard holes
 * when `board` is supplied. For off-board terminal components (`servo`, `power-supply`),
 * terminal coordinates are stored in absolute canvas space.
 */
export function createComponentInstance(
  type: ComponentType,
  id: ComponentId,
  x: number,
  y: number,
  board?: BoardProfile,
): ComponentInstance {
  const used = new Set<string>();
  const pinAt = (dx: number, dy: number): PinAttachment =>
    makePinAttachment(x + dx, y + dy, board, used);

  switch (type) {
    case "led": {
      const comp: LedComponent = {
        id,
        type: "led",
        x,
        y,
        rotation: 0,
        pins: {
          anode: pinAt(0, 0),
          cathode: pinAt(22, 0),
        },
        props: { color: "red" },
      };
      return comp;
    }
    case "resistor": {
      const comp: ResistorComponent = {
        id,
        type: "resistor",
        x,
        y,
        rotation: 0,
        pins: {
          a: pinAt(0, 0),
          b: pinAt(66, 0),
        },
        props: { ohms: 220 },
      };
      return comp;
    }
    case "button": {
      const comp: ButtonComponent = {
        id,
        type: "button",
        x,
        y,
        rotation: 0,
        pins: {
          a1: pinAt(0, 0),
          a2: pinAt(44, 0),
          b1: pinAt(0, 66),
          b2: pinAt(44, 66),
        },
        props: {},
      };
      return comp;
    }
    case "rgb-led": {
      const comp: RgbLedComponent = {
        id,
        type: "rgb-led",
        x,
        y,
        rotation: 0,
        pins: {
          p1: pinAt(0, 0),
          p2: pinAt(22, 0),
          p3: pinAt(44, 0),
          p4: pinAt(66, 0),
        },
        props: { pinOrder: ["R", "GND", "G", "B"] },
      };
      return comp;
    }
    case "buzzer": {
      const comp: BuzzerComponent = {
        id,
        type: "buzzer",
        x,
        y,
        rotation: 0,
        pins: {
          pos: pinAt(0, 0),
          neg: pinAt(44, 0),
        },
        props: {},
      };
      return comp;
    }
    case "photodiode": {
      const comp: PhotodiodeComponent = {
        id,
        type: "photodiode",
        x,
        y,
        rotation: 0,
        pins: {
          anode: pinAt(0, 0),
          cathode: pinAt(22, 0),
        },
        props: {},
      };
      return comp;
    }
    case "lm35": {
      const comp: Lm35Component = {
        id,
        type: "lm35",
        x,
        y,
        rotation: 0,
        pins: {
          left: pinAt(0, 0),
          mid: pinAt(22, 0),
          right: pinAt(44, 0),
        },
        props: { facing: "front" },
      };
      return comp;
    }
    case "potentiometer": {
      const comp: PotentiometerComponent = {
        id,
        type: "potentiometer",
        x,
        y,
        rotation: 0,
        pins: {
          left: pinAt(0, 0),
          wiper: pinAt(22, 0),
          right: pinAt(44, 0),
        },
        props: { ohms: 10000 },
      };
      return comp;
    }
    case "servo": {
      const comp: ServoComponent = {
        id,
        type: "servo",
        x,
        y,
        rotation: 0,
        pins: {},
        terminals: {
          gnd: { x: x + 0, y: y + 20, maxConnections: 1, label: "GND (棕/黑)" },
          vcc: { x: x + 0, y: y + 42, maxConnections: 1, label: "VCC 5V (红)" },
          signal: { x: x + 0, y: y + 64, maxConnections: 1, label: "信号 (橙/黄)" },
        },
        props: {
          wireColors: {
            gnd: "brown",
            vcc: "red",
            signal: "orange",
          },
          pinOrder: ["gnd", "vcc", "signal"],
        },
      };
      return comp;
    }
    case "power-supply": {
      const comp: PowerSupplyComponent = {
        id,
        type: "power-supply",
        x,
        y,
        rotation: 0,
        pins: {},
        terminals: {
          pos: {
            x: x + 0,
            y: y + 24,
            maxConnections: Number.POSITIVE_INFINITY,
            label: "+ 正极",
          },
          neg: {
            x: x + 0,
            y: y + 56,
            maxConnections: Number.POSITIVE_INFINITY,
            label: "- 负极 (GND)",
          },
        },
        props: {
          supplyType: "regulated-5v",
          voltageLabel: "5V 稳压电源",
        },
      };
      return comp;
    }
  }
}

export type ResistorBandColorKey =
  | "black"
  | "brown"
  | "red"
  | "orange"
  | "yellow"
  | "green"
  | "blue"
  | "violet"
  | "grey"
  | "white"
  | "gold"
  | "silver";

export interface ResistorBandColorSpec {
  key: ResistorBandColorKey;
  labelZh: string;
  hex: string;
}

const BAND_COLORS: Readonly<Record<ResistorBandColorKey, ResistorBandColorSpec>> = {
  black: { key: "black", labelZh: "黑", hex: "#1f2328" },
  brown: { key: "brown", labelZh: "棕", hex: "#7c4722" },
  red: { key: "red", labelZh: "红", hex: "#d93025" },
  orange: { key: "orange", labelZh: "橙", hex: "#f2711c" },
  yellow: { key: "yellow", labelZh: "黄", hex: "#f4c430" },
  green: { key: "green", labelZh: "绿", hex: "#2e8b57" },
  blue: { key: "blue", labelZh: "蓝", hex: "#2563eb" },
  violet: { key: "violet", labelZh: "紫", hex: "#7c3aed" },
  grey: { key: "grey", labelZh: "灰", hex: "#6b7280" },
  white: { key: "white", labelZh: "白", hex: "#f3f4f6" },
  gold: { key: "gold", labelZh: "金", hex: "#d4af37" },
  silver: { key: "silver", labelZh: "银", hex: "#c0c0c0" },
};

const DIGIT_BAND_KEYS: readonly ResistorBandColorKey[] = [
  "black",
  "brown",
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "violet",
  "grey",
  "white",
];

function multiplierKeyForExponent(exp: number): ResistorBandColorKey {
  if (exp === -2) return "silver";
  if (exp === -1) return "gold";
  const clamped = Math.max(0, Math.min(9, exp));
  return DIGIT_BAND_KEYS[clamped] ?? "black";
}

/**
 * Converts a resistance in ohms to standard 4-band (±5% gold tolerance) color specs.
 * Examples: 220 -> 红红棕金, 10000 -> 棕黑橙金.
 */
export function ohmsTo4BandColors(
  ohms: number,
): [
  ResistorBandColorSpec,
  ResistorBandColorSpec,
  ResistorBandColorSpec,
  ResistorBandColorSpec,
] {
  if (!Number.isFinite(ohms) || ohms <= 0) {
    return [
      BAND_COLORS.black,
      BAND_COLORS.black,
      BAND_COLORS.black,
      BAND_COLORS.gold,
    ];
  }

  let exp = Math.floor(Math.log10(ohms)) - 1;
  let sig = Math.round(ohms / 10 ** exp);

  if (sig >= 100) {
    sig = Math.round(sig / 10);
    exp += 1;
  } else if (sig < 10) {
    exp -= 1;
    sig = Math.round(ohms / 10 ** exp);
  }

  const clampedSig = Math.max(10, Math.min(99, sig));
  const clampedExp = Math.max(-2, Math.min(9, exp));

  const d1 = Math.floor(clampedSig / 10);
  const d2 = clampedSig % 10;

  const band1 = BAND_COLORS[DIGIT_BAND_KEYS[d1] ?? "black"];
  const band2 = BAND_COLORS[DIGIT_BAND_KEYS[d2] ?? "black"];
  const band3 = BAND_COLORS[multiplierKeyForExponent(clampedExp)];
  const band4 = BAND_COLORS.gold;

  return [band1, band2, band3, band4];
}

export interface Lm35ElectricalPins {
  vccKey: "left" | "right";
  voutKey: "mid";
  gndKey: "left" | "right";
  vcc: PinAttachment;
  vout: PinAttachment;
  gnd: PinAttachment;
}

/**
 * Resolves which physical pin of an LM35 corresponds to VCC (+5V), Vout, and GND.
 * Physical rotation already moves `pins.left` and `pins.right` to their rotated
 * board holes, so only `facing` ("front" flat marked face vs "back" flipped face)
 * swaps which pin key is VCC versus GND.
 */
export function getLm35ElectricalPins(comp: Lm35Component): Lm35ElectricalPins {
  if (comp.props.facing === "back") {
    return {
      vccKey: "right",
      voutKey: "mid",
      gndKey: "left",
      vcc: comp.pins.right,
      vout: comp.pins.mid,
      gnd: comp.pins.left,
    };
  }

  return {
    vccKey: "left",
    voutKey: "mid",
    gndKey: "right",
    vcc: comp.pins.left,
    vout: comp.pins.mid,
    gnd: comp.pins.right,
  };
}

export type RgbPinKey = "p1" | "p2" | "p3" | "p4";

const RGB_PIN_KEYS: readonly [RgbPinKey, RgbPinKey, RgbPinKey, RgbPinKey] = [
  "p1",
  "p2",
  "p3",
  "p4",
];

export interface RgbResolvedPin {
  pinKey: RgbPinKey;
  role: RgbPinRole;
  attachment: PinAttachment;
}

/**
 * Looks up the physical pin key and attachment for a logical RGB role ("R" | "G" | "B" | "GND").
 */
export function getRgbPinByRole(
  comp: RgbLedComponent,
  role: RgbPinRole,
): RgbResolvedPin | undefined {
  const index = comp.props.pinOrder.indexOf(role);
  if (index < 0) return undefined;
  const pinKey = RGB_PIN_KEYS[index];
  if (!pinKey) return undefined;
  return {
    pinKey,
    role,
    attachment: comp.pins[pinKey],
  };
}
