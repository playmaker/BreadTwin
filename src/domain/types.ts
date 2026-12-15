
declare const nodeIdBrand: unique symbol;
declare const componentIdBrand: unique symbol;
declare const wireIdBrand: unique symbol;
declare const netIdBrand: unique symbol;
declare const boardIdBrand: unique symbol;
declare const courseIdBrand: unique symbol;

export type NodeId = string & { readonly [nodeIdBrand]: "NodeId" };
export type ComponentId = string & { readonly [componentIdBrand]: "ComponentId" };
export type WireId = string & { readonly [wireIdBrand]: "WireId" };
export type NetId = string & { readonly [netIdBrand]: "NetId" };
export type BoardId = string & { readonly [boardIdBrand]: "BoardId" };
export type CourseId = string & { readonly [courseIdBrand]: "CourseId" };

export const nodeId = (value: string): NodeId => value as NodeId;
export const componentId = (value: string): ComponentId => value as ComponentId;
export const wireId = (value: string): WireId => value as WireId;
export const netId = (value: string): NetId => value as NetId;
export const boardId = (value: string): BoardId => value as BoardId;
export const courseId = (value: string): CourseId => value as CourseId;

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
  rx?: number;
}

export type PowerRole = "logic" | "aux" | "gnd";
export type SignalKind = "gpio" | "analog" | "pwm" | "usb-serial" | "shared-display" | "shared-button" | "reserved" | "nfc";

export interface PinCapabilities {
  power?: PowerRole;
  signals?: readonly SignalKind[];
  pinNumber?: string;
}

export interface BreadboardPosition {
  col: number;
  half: "top" | "bottom";
  row: number;
  rowLabel?: string;
}

export interface BoardNode {
  id: NodeId;
  kind: "board-pin" | "breadboard-hole";
  silkscreen: string;
  displayName: string;
  x: number;
  y: number;
  maxConnections: number;
  railGroupId: string;
  capabilities?: PinCapabilities;
  breadboardPos?: BreadboardPosition;
}

export type VisualPrimitive =
  | { kind: "rect"; id: string; rect: Rect; fill: string; stroke?: string; strokeWidth?: number; rx?: number; shadow?: boolean; dashed?: boolean; dashPattern?: string; label?: string; labelFill?: string; labelSize?: number; labelWeight?: "normal" | "bold"; labelDy?: number }
  | { kind: "circle"; id: string; cx: number; cy: number; r: number; fill: string; stroke?: string; strokeWidth?: number }
  | { kind: "led-matrix"; id: string; x: number; y: number; size: number; gap: number; fill: string; lit?: number }
  | { kind: "text"; id: string; text: string; x: number; y: number; size?: number; anchor?: "start" | "middle" | "end"; color?: string; weight?: "normal" | "bold"; rotate?: number };

export interface HeaderBankVisual {
  id: string;
  label: string;
  rect: Rect;
  color: "black" | "red" | "blue" | "green";
  orientation: "horizontal" | "vertical";
  labelPosition: "top" | "bottom" | "left" | "right";
}

export interface BoardLabelVisual {
  text: string;
  x: number;
  y: number;
  size?: number;
  anchor?: "start" | "middle" | "end";
  color?: string;
  weight?: "normal" | "bold";
}

export interface BreadboardVisual {
  body: Rect;
  trench: Rect;
  columnLabelsY: {
    top: number;
    bottom: number;
  };
  rowLabelsX?: number;
  powerRailLines?: readonly { kind: "pos" | "neg"; x1: number; y1: number; x2: number; y2: number }[];
}

export interface WorkbenchZoneVisual {
  rect: Rect;
  label: string;
  hint: string;
}

export interface BoardVisualLayout {
  primitives: readonly VisualPrimitive[];
  headerBanks: readonly HeaderBankVisual[];
  breadboard?: BreadboardVisual;
  workbenchZone: WorkbenchZoneVisual;
  silkscreenLabels: readonly BoardLabelVisual[];
}

export interface PowerRailNames {
  logic: string;
  aux?: string;
  gnd: string;
}

export interface BoardProfile {
  id: BoardId;
  name: string;
  shortName: string;
  description: string;
  logicVoltage: 5 | 3.3;
  auxVoltage?: 5 | 3.3;
  controllerName: string;
  shieldName: string;
  powerNames: PowerRailNames;
  viewport: {
    width: number;
    height: number;
  };
  nodes: readonly BoardNode[];
  visual: BoardVisualLayout;
}

export type Endpoint =
  | { kind: "board-node"; nodeId: NodeId }
  | { kind: "terminal"; componentId: ComponentId; pinKey: string }
  | { kind: "floating"; x: number; y: number };

export const WIRE_COLORS = [
  "red",
  "black",
  "brown",
  "green",
  "blue",
  "yellow",
  "white",
  "orange",
] as const;

export type WireColor = (typeof WIRE_COLORS)[number];

export interface Wire {
  id: WireId;
  from: Endpoint;
  to: Endpoint;
  color: WireColor;
  controlPoints: Point[];
  label?: string;
}

export interface PinAttachment {
  nodeId: NodeId | null;
  x: number;
  y: number;
}

export interface TerminalSpec {
  x: number;
  y: number;
  maxConnections: number;
  label: string;
}

export const RGB_PIN_ROLES = ["R", "G", "B", "GND"] as const;
export type RgbPinRole = (typeof RGB_PIN_ROLES)[number];

export const SERVO_PIN_ROLES = ["gnd", "vcc", "signal"] as const;
export type ServoPinRole = (typeof SERVO_PIN_ROLES)[number];

export const EXTERNAL_SUPPLY_TYPES = [
  "regulated-5v",
  "battery-6xaa",
  "battery-9v",
  "other",
] as const;
export type ExternalSupplyType = (typeof EXTERNAL_SUPPLY_TYPES)[number];

export const LED_COLORS = ["red", "yellow", "green"] as const;
export type LedColor = (typeof LED_COLORS)[number];

export const ROTATIONS = [0, 90, 180, 270] as const;
export type Rotation = (typeof ROTATIONS)[number];

export const COMPONENT_TYPES = [
  "led",
  "resistor",
  "button",
  "rgb-led",
  "buzzer",
  "photodiode",
  "lm35",
  "potentiometer",
  "servo",
  "power-supply",
] as const;
export type ComponentType = (typeof COMPONENT_TYPES)[number];

interface ComponentBase {
  id: ComponentId;
  x: number;
  y: number;
  rotation: Rotation;
  label?: string;
}

export interface LedComponent extends ComponentBase {
  type: "led";
  pins: {
    anode: PinAttachment;
    cathode: PinAttachment;
  };
  props: {
    color: LedColor;
  };
}

export interface ResistorComponent extends ComponentBase {
  type: "resistor";
  pins: {
    a: PinAttachment;
    b: PinAttachment;
  };
  props: {
    ohms: number;
  };
}

export interface ButtonComponent extends ComponentBase {
  type: "button";
  pins: {
    a1: PinAttachment;
    a2: PinAttachment;
    b1: PinAttachment;
    b2: PinAttachment;
  };
  props: Record<string, never>;
}

export interface RgbLedComponent extends ComponentBase {
  type: "rgb-led";
  pins: {
    p1: PinAttachment;
    p2: PinAttachment;
    p3: PinAttachment;
    p4: PinAttachment;
  };
  props: {
    pinOrder: [RgbPinRole, RgbPinRole, RgbPinRole, RgbPinRole];
  };
}

export interface BuzzerComponent extends ComponentBase {
  type: "buzzer";
  pins: {
    pos: PinAttachment;
    neg: PinAttachment;
  };
  props: Record<string, never>;
}

export interface PhotodiodeComponent extends ComponentBase {
  type: "photodiode";
  pins: {
    anode: PinAttachment;
    cathode: PinAttachment;
  };
  props: Record<string, never>;
}

export interface Lm35Component extends ComponentBase {
  type: "lm35";
  pins: {
    left: PinAttachment;
    mid: PinAttachment;
    right: PinAttachment;
  };
  props: {
    facing: "front" | "back";
  };
}

export interface PotentiometerComponent extends ComponentBase {
  type: "potentiometer";
  pins: {
    left: PinAttachment;
    wiper: PinAttachment;
    right: PinAttachment;
  };
  props: {
    ohms: number;
  };
}

export interface ServoComponent extends ComponentBase {
  type: "servo";
  pins: Record<string, never>;
  terminals: {
    vcc: TerminalSpec;
    gnd: TerminalSpec;
    signal: TerminalSpec;
  };
  props: {
    wireColors: {
      vcc: WireColor;
      gnd: WireColor;
      signal: WireColor;
    };
    pinOrder: [ServoPinRole, ServoPinRole, ServoPinRole];
  };
}

export interface PowerSupplyComponent extends ComponentBase {
  type: "power-supply";
  pins: Record<string, never>;
  terminals: {
    pos: TerminalSpec;
    neg: TerminalSpec;
  };
  props: {
    supplyType: ExternalSupplyType;
    voltageLabel: string;
  };
}

export type BreadboardComponentInstance =
  | LedComponent
  | ResistorComponent
  | ButtonComponent
  | RgbLedComponent
  | BuzzerComponent
  | PhotodiodeComponent
  | Lm35Component
  | PotentiometerComponent;

export type TerminalComponentInstance = ServoComponent | PowerSupplyComponent;

export type ComponentInstance =
  | BreadboardComponentInstance
  | TerminalComponentInstance;

export interface CircuitDocument {
  schemaVersion: 1;
  layoutId: BoardId;
  powerRailSplit?: boolean;
  selectedCourseId?: CourseId | null;
  components: ComponentInstance[];
  wires: Wire[];
}

export type RuleSeverity = "error" | "warning" | "info" | "pass";

export interface CheckIssue {
  id: string;
  ruleId: string;
  severity: RuleSeverity;
  message: string;
  suggestion?: string;
  targetComponentIds: ComponentId[];
  targetWireIds: WireId[];
  targetNodeIds: NodeId[];
}

export interface CheckReport {
  issues: CheckIssue[];
  counts: {
    error: number;
    warning: number;
    info: number;
    pass: number;
  };
}
