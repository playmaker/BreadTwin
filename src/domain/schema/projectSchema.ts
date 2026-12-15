import { DEFAULT_BOARD_ID, getBoardProfile, getNodeById } from "../plugins/registry";
import {
  boardId,
  COMPONENT_TYPES,
  componentId,
  courseId,
  EXTERNAL_SUPPLY_TYPES,
  LED_COLORS,
  nodeId,
  RGB_PIN_ROLES,
  ROTATIONS,
  SERVO_PIN_ROLES,
  WIRE_COLORS,
  wireId,
  type BoardProfile,
  type CircuitDocument,
  type ComponentInstance,
  type ComponentType,
  type Endpoint,
  type ExternalSupplyType,
  type LedColor,
  type PinAttachment,
  type Point,
  type RgbPinRole,
  type Rotation,
  type ServoPinRole,
  type TerminalSpec,
  type Wire,
  type WireColor,
} from "../types";

export type ParseProjectResult =
  | { ok: true; document: CircuitDocument }
  | { ok: false; error: string };

type JsonRecord = Record<string, unknown>;

const UNLIMITED_SERIALIZED = "unlimited";

const COMPONENT_TYPE_SET = new Set<string>(COMPONENT_TYPES);
const WIRE_COLOR_SET = new Set<string>(WIRE_COLORS);
const LED_COLOR_SET = new Set<string>(LED_COLORS);
const EXTERNAL_SUPPLY_SET = new Set<string>(EXTERNAL_SUPPLY_TYPES);
const ROTATION_SET = new Set<number>(ROTATIONS);
const RGB_ROLE_SET = new Set<string>(RGB_PIN_ROLES);
const SERVO_ROLE_SET = new Set<string>(SERVO_PIN_ROLES);

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isWireColor(value: unknown): value is WireColor {
  return typeof value === "string" && WIRE_COLOR_SET.has(value);
}

function isRotation(value: unknown): value is Rotation {
  return typeof value === "number" && ROTATION_SET.has(value);
}

function parsePinAttachment(
  raw: unknown,
  board: BoardProfile,
  context: string,
): { ok: true; pin: PinAttachment } | { ok: false; error: string } {
  if (!isRecord(raw)) {
    return { ok: false, error: `${context} 引脚数据必须是对象。` };
  }
  if (!isFiniteNumber(raw.x) || !isFiniteNumber(raw.y)) {
    return { ok: false, error: `${context} 引脚坐标 (x, y) 必须是有效数字。` };
  }
  if (raw.nodeId !== null && !isNonEmptyString(raw.nodeId)) {
    return { ok: false, error: `${context} 引脚的 nodeId 必须是非空字符串或 null。` };
  }
  if (raw.nodeId !== null) {
    const parsedNodeId = nodeId(raw.nodeId);
    if (!getNodeById(board, parsedNodeId)) {
      return {
        ok: false,
        error: `${context} 引脚引用了当前电路板不存在的孔位：${raw.nodeId}。`,
      };
    }
    return { ok: true, pin: { nodeId: parsedNodeId, x: raw.x, y: raw.y } };
  }
  return { ok: true, pin: { nodeId: null, x: raw.x, y: raw.y } };
}

function parseTerminalSpec(
  raw: unknown,
  allowUnlimited: boolean,
  context: string,
): { ok: true; terminal: TerminalSpec } | { ok: false; error: string } {
  if (!isRecord(raw)) {
    return { ok: false, error: `${context} 端子数据必须是对象。` };
  }
  if (!isFiniteNumber(raw.x) || !isFiniteNumber(raw.y)) {
    return { ok: false, error: `${context} 端子坐标 (x, y) 必须是有效数字。` };
  }
  if (typeof raw.label !== "string") {
    return { ok: false, error: `${context} 端子 label 必须是字符串。` };
  }

  let maxConnections: number;
  if (
    allowUnlimited &&
    (raw.maxConnections === UNLIMITED_SERIALIZED || raw.maxConnections === null)
  ) {
    maxConnections = Number.POSITIVE_INFINITY;
  } else if (
    isFiniteNumber(raw.maxConnections) &&
    Number.isInteger(raw.maxConnections) &&
    raw.maxConnections >= 1
  ) {
    maxConnections = raw.maxConnections;
  } else {
    return {
      ok: false,
      error: `${context} 端子的 maxConnections 必须是正整数${allowUnlimited ? '或 "unlimited"' : ""}。`,
    };
  }

  return {
    ok: true,
    terminal: {
      x: raw.x,
      y: raw.y,
      maxConnections,
      label: raw.label,
    },
  };
}

function parseUniqueTuple<T extends string>(
  raw: unknown,
  expectedLength: number,
  allowedSet: Set<string>,
  context: string,
): { ok: true; tuple: T[] } | { ok: false; error: string } {
  if (!Array.isArray(raw) || raw.length !== expectedLength) {
    return {
      ok: false,
      error: `${context} 必须是长度为 ${expectedLength} 的数组。`,
    };
  }
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of raw) {
    if (typeof item !== "string" || !allowedSet.has(item)) {
      return { ok: false, error: `${context} 包含无效的引脚角色：${String(item)}。` };
    }
    if (seen.has(item)) {
      return { ok: false, error: `${context} 包含重复的引脚角色：${item}。` };
    }
    seen.add(item);
    out.push(item as T);
  }
  return { ok: true, tuple: out };
}

function parseComponent(
  raw: unknown,
  index: number,
  board: BoardProfile,
): { ok: true; component: ComponentInstance } | { ok: false; error: string } {
  const prefix = `第 ${index + 1} 个元件`;
  if (!isRecord(raw)) {
    return { ok: false, error: `${prefix}必须是 JSON 对象。` };
  }
  if (!isNonEmptyString(raw.id)) {
    return { ok: false, error: `${prefix}缺少有效的字符串 id。` };
  }
  if (typeof raw.type !== "string" || !COMPONENT_TYPE_SET.has(raw.type)) {
    return { ok: false, error: `${prefix} (${raw.id}) 的元件类型无效：${String(raw.type)}。` };
  }
  if (!isFiniteNumber(raw.x) || !isFiniteNumber(raw.y)) {
    return { ok: false, error: `元件 ${raw.id} 的坐标 (x, y) 必须是有效数字。` };
  }
  if (!isRotation(raw.rotation)) {
    return { ok: false, error: `元件 ${raw.id} 的旋转角度 rotation 必须是 0、90、180 或 270。` };
  }
  if (raw.label !== undefined && typeof raw.label !== "string") {
    return { ok: false, error: `元件 ${raw.id} 的 label 必须是字符串。` };
  }

  const id = componentId(raw.id);
  const type = raw.type as ComponentType;
  const base = {
    id,
    x: raw.x,
    y: raw.y,
    rotation: raw.rotation,
    ...(raw.label !== undefined ? { label: raw.label } : {}),
  };

  if (!isRecord(raw.props)) {
    return { ok: false, error: `元件 ${raw.id} 缺少有效的 props 对象。` };
  }

  const requirePin = (
    pinsObj: JsonRecord,
    pinKey: string,
  ): { ok: true; pin: PinAttachment } | { ok: false; error: string } =>
    parsePinAttachment(pinsObj[pinKey], board, `元件 ${raw.id} 的 ${pinKey}`);

  switch (type) {
    case "led": {
      if (!isRecord(raw.pins)) {
        return { ok: false, error: `元件 ${raw.id} 缺少 pins 对象。` };
      }
      const anode = requirePin(raw.pins, "anode");
      if (!anode.ok) return anode;
      const cathode = requirePin(raw.pins, "cathode");
      if (!cathode.ok) return cathode;
      if (typeof raw.props.color !== "string" || !LED_COLOR_SET.has(raw.props.color)) {
        return { ok: false, error: `LED 元件 ${raw.id} 的颜色 props.color 无效。` };
      }
      return {
        ok: true,
        component: {
          ...base,
          type: "led",
          pins: { anode: anode.pin, cathode: cathode.pin },
          props: { color: raw.props.color as LedColor },
        },
      };
    }

    case "resistor": {
      if (!isRecord(raw.pins)) {
        return { ok: false, error: `元件 ${raw.id} 缺少 pins 对象。` };
      }
      const a = requirePin(raw.pins, "a");
      if (!a.ok) return a;
      const b = requirePin(raw.pins, "b");
      if (!b.ok) return b;
      if (!isFiniteNumber(raw.props.ohms) || raw.props.ohms <= 0) {
        return { ok: false, error: `电阻元件 ${raw.id} 的阻值 props.ohms 必须是大于 0 的数字。` };
      }
      return {
        ok: true,
        component: {
          ...base,
          type: "resistor",
          pins: { a: a.pin, b: b.pin },
          props: { ohms: raw.props.ohms },
        },
      };
    }

    case "button": {
      if (!isRecord(raw.pins)) {
        return { ok: false, error: `元件 ${raw.id} 缺少 pins 对象。` };
      }
      const a1 = requirePin(raw.pins, "a1");
      if (!a1.ok) return a1;
      const a2 = requirePin(raw.pins, "a2");
      if (!a2.ok) return a2;
      const b1 = requirePin(raw.pins, "b1");
      if (!b1.ok) return b1;
      const b2 = requirePin(raw.pins, "b2");
      if (!b2.ok) return b2;
      return {
        ok: true,
        component: {
          ...base,
          type: "button",
          pins: { a1: a1.pin, a2: a2.pin, b1: b1.pin, b2: b2.pin },
          props: {},
        },
      };
    }

    case "rgb-led": {
      if (!isRecord(raw.pins)) {
        return { ok: false, error: `元件 ${raw.id} 缺少 pins 对象。` };
      }
      const p1 = requirePin(raw.pins, "p1");
      if (!p1.ok) return p1;
      const p2 = requirePin(raw.pins, "p2");
      if (!p2.ok) return p2;
      const p3 = requirePin(raw.pins, "p3");
      if (!p3.ok) return p3;
      const p4 = requirePin(raw.pins, "p4");
      if (!p4.ok) return p4;
      const pinOrder = parseUniqueTuple<RgbPinRole>(
        raw.props.pinOrder,
        4,
        RGB_ROLE_SET,
        `RGB LED 元件 ${raw.id} 的 props.pinOrder`,
      );
      if (!pinOrder.ok) return pinOrder;
      const [r1, r2, r3, r4] = pinOrder.tuple;
      if (!r1 || !r2 || !r3 || !r4) {
        return { ok: false, error: `RGB LED 元件 ${raw.id} 的 props.pinOrder 长度无效。` };
      }
      return {
        ok: true,
        component: {
          ...base,
          type: "rgb-led",
          pins: { p1: p1.pin, p2: p2.pin, p3: p3.pin, p4: p4.pin },
          props: { pinOrder: [r1, r2, r3, r4] },
        },
      };
    }

    case "buzzer": {
      if (!isRecord(raw.pins)) {
        return { ok: false, error: `元件 ${raw.id} 缺少 pins 对象。` };
      }
      const pos = requirePin(raw.pins, "pos");
      if (!pos.ok) return pos;
      const neg = requirePin(raw.pins, "neg");
      if (!neg.ok) return neg;
      return {
        ok: true,
        component: {
          ...base,
          type: "buzzer",
          pins: { pos: pos.pin, neg: neg.pin },
          props: {},
        },
      };
    }

    case "photodiode": {
      if (!isRecord(raw.pins)) {
        return { ok: false, error: `元件 ${raw.id} 缺少 pins 对象。` };
      }
      const anode = requirePin(raw.pins, "anode");
      if (!anode.ok) return anode;
      const cathode = requirePin(raw.pins, "cathode");
      if (!cathode.ok) return cathode;
      return {
        ok: true,
        component: {
          ...base,
          type: "photodiode",
          pins: { anode: anode.pin, cathode: cathode.pin },
          props: {},
        },
      };
    }

    case "lm35": {
      if (!isRecord(raw.pins)) {
        return { ok: false, error: `元件 ${raw.id} 缺少 pins 对象。` };
      }
      const left = requirePin(raw.pins, "left");
      if (!left.ok) return left;
      const mid = requirePin(raw.pins, "mid");
      if (!mid.ok) return mid;
      const right = requirePin(raw.pins, "right");
      if (!right.ok) return right;
      if (raw.props.facing !== "front" && raw.props.facing !== "back") {
        return { ok: false, error: `LM35 元件 ${raw.id} 的朝向 props.facing 必须是 "front" 或 "back"。` };
      }
      return {
        ok: true,
        component: {
          ...base,
          type: "lm35",
          pins: { left: left.pin, mid: mid.pin, right: right.pin },
          props: { facing: raw.props.facing },
        },
      };
    }

    case "potentiometer": {
      if (!isRecord(raw.pins)) {
        return { ok: false, error: `元件 ${raw.id} 缺少 pins 对象。` };
      }
      const left = requirePin(raw.pins, "left");
      if (!left.ok) return left;
      const wiper = requirePin(raw.pins, "wiper");
      if (!wiper.ok) return wiper;
      const right = requirePin(raw.pins, "right");
      if (!right.ok) return right;
      if (!isFiniteNumber(raw.props.ohms) || raw.props.ohms <= 0) {
        return { ok: false, error: `电位器元件 ${raw.id} 的阻值 props.ohms 必须是大于 0 的数字。` };
      }
      return {
        ok: true,
        component: {
          ...base,
          type: "potentiometer",
          pins: { left: left.pin, wiper: wiper.pin, right: right.pin },
          props: { ohms: raw.props.ohms },
        },
      };
    }

    case "servo": {
      if (!isRecord(raw.terminals)) {
        return { ok: false, error: `舵机元件 ${raw.id} 缺少 terminals 对象。` };
      }
      const vcc = parseTerminalSpec(raw.terminals.vcc, false, `舵机 ${raw.id} 的 vcc`);
      if (!vcc.ok) return vcc;
      const gnd = parseTerminalSpec(raw.terminals.gnd, false, `舵机 ${raw.id} 的 gnd`);
      if (!gnd.ok) return gnd;
      const signal = parseTerminalSpec(raw.terminals.signal, false, `舵机 ${raw.id} 的 signal`);
      if (!signal.ok) return signal;

      if (!isRecord(raw.props.wireColors)) {
        return { ok: false, error: `舵机元件 ${raw.id} 缺少 props.wireColors 对象。` };
      }
      const wc = raw.props.wireColors;
      if (!isWireColor(wc.vcc) || !isWireColor(wc.gnd) || !isWireColor(wc.signal)) {
        return { ok: false, error: `舵机元件 ${raw.id} 的 props.wireColors 包含无效的导线颜色。` };
      }
      const pinOrder = parseUniqueTuple<ServoPinRole>(
        raw.props.pinOrder,
        3,
        SERVO_ROLE_SET,
        `舵机元件 ${raw.id} 的 props.pinOrder`,
      );
      if (!pinOrder.ok) return pinOrder;
      const [s1, s2, s3] = pinOrder.tuple;
      if (!s1 || !s2 || !s3) {
        return { ok: false, error: `舵机元件 ${raw.id} 的 props.pinOrder 长度无效。` };
      }
      return {
        ok: true,
        component: {
          ...base,
          type: "servo",
          pins: {},
          terminals: {
            vcc: vcc.terminal,
            gnd: gnd.terminal,
            signal: signal.terminal,
          },
          props: {
            wireColors: {
              vcc: wc.vcc,
              gnd: wc.gnd,
              signal: wc.signal,
            },
            pinOrder: [s1, s2, s3],
          },
        },
      };
    }

    case "power-supply": {
      if (!isRecord(raw.terminals)) {
        return { ok: false, error: `外部电源元件 ${raw.id} 缺少 terminals 对象。` };
      }
      const pos = parseTerminalSpec(raw.terminals.pos, true, `外部电源 ${raw.id} 的 pos`);
      if (!pos.ok) return pos;
      const neg = parseTerminalSpec(raw.terminals.neg, true, `外部电源 ${raw.id} 的 neg`);
      if (!neg.ok) return neg;

      if (
        typeof raw.props.supplyType !== "string" ||
        !EXTERNAL_SUPPLY_SET.has(raw.props.supplyType)
      ) {
        return { ok: false, error: `外部电源元件 ${raw.id} 的 props.supplyType 无效。` };
      }
      if (typeof raw.props.voltageLabel !== "string") {
        return { ok: false, error: `外部电源元件 ${raw.id} 的 props.voltageLabel 必须是字符串。` };
      }
      return {
        ok: true,
        component: {
          ...base,
          type: "power-supply",
          pins: {},
          terminals: {
            pos: pos.terminal,
            neg: neg.terminal,
          },
          props: {
            supplyType: raw.props.supplyType as ExternalSupplyType,
            voltageLabel: raw.props.voltageLabel,
          },
        },
      };
    }
  }
}

function parseEndpoint(
  raw: unknown,
  board: BoardProfile,
  componentsById: Map<string, ComponentInstance>,
  context: string,
): { ok: true; endpoint: Endpoint } | { ok: false; error: string } {
  if (!isRecord(raw) || typeof raw.kind !== "string") {
    return { ok: false, error: `${context} 必须是带有 kind 字段的对象。` };
  }

  switch (raw.kind) {
    case "board-node": {
      if (!isNonEmptyString(raw.nodeId)) {
        return { ok: false, error: `${context} 的 nodeId 必须是非空字符串。` };
      }
      const nid = nodeId(raw.nodeId);
      if (!getNodeById(board, nid)) {
        return {
          ok: false,
          error: `${context} 引用了当前电路板不存在的孔位：${raw.nodeId}。`,
        };
      }
      return { ok: true, endpoint: { kind: "board-node", nodeId: nid } };
    }

    case "terminal": {
      if (!isNonEmptyString(raw.componentId) || !isNonEmptyString(raw.pinKey)) {
        return {
          ok: false,
          error: `${context} 必须包含非空的 componentId 与 pinKey。`,
        };
      }
      const target = componentsById.get(raw.componentId);
      if (!target) {
        return {
          ok: false,
          error: `${context} 引用了不存在的元件：${raw.componentId}。`,
        };
      }
      if (target.type !== "servo" && target.type !== "power-supply") {
        return {
          ok: false,
          error: `${context} 引用的元件 ${raw.componentId} 不是板外端子元件。`,
        };
      }
      if (!(raw.pinKey in target.terminals)) {
        return {
          ok: false,
          error: `${context} 引用了元件 ${raw.componentId} 不存在的端子：${raw.pinKey}。`,
        };
      }
      return {
        ok: true,
        endpoint: {
          kind: "terminal",
          componentId: componentId(raw.componentId),
          pinKey: raw.pinKey,
        },
      };
    }

    case "floating": {
      if (!isFiniteNumber(raw.x) || !isFiniteNumber(raw.y)) {
        return { ok: false, error: `${context} 的悬空坐标 (x, y) 必须是有效数字。` };
      }
      return { ok: true, endpoint: { kind: "floating", x: raw.x, y: raw.y } };
    }

    default:
      return { ok: false, error: `${context} 的端点类型无效：${raw.kind}。` };
  }
}

function parseWire(
  raw: unknown,
  index: number,
  board: BoardProfile,
  componentsById: Map<string, ComponentInstance>,
): { ok: true; wire: Wire } | { ok: false; error: string } {
  const prefix = `第 ${index + 1} 根导线`;
  if (!isRecord(raw)) {
    return { ok: false, error: `${prefix}必须是 JSON 对象。` };
  }
  if (!isNonEmptyString(raw.id)) {
    return { ok: false, error: `${prefix}缺少有效的字符串 id。` };
  }
  if (!isWireColor(raw.color)) {
    return { ok: false, error: `导线 ${raw.id} 的颜色无效：${String(raw.color)}。` };
  }
  if (!Array.isArray(raw.controlPoints)) {
    return { ok: false, error: `导线 ${raw.id} 的 controlPoints 必须是数组。` };
  }

  const controlPoints: Point[] = [];
  for (let i = 0; i < raw.controlPoints.length; i += 1) {
    const pt = raw.controlPoints[i];
    if (!isRecord(pt) || !isFiniteNumber(pt.x) || !isFiniteNumber(pt.y)) {
      return {
        ok: false,
        error: `导线 ${raw.id} 的第 ${i + 1} 个控制点坐标无效。`,
      };
    }
    controlPoints.push({ x: pt.x, y: pt.y });
  }

  if (raw.label !== undefined && typeof raw.label !== "string") {
    return { ok: false, error: `导线 ${raw.id} 的 label 必须是字符串。` };
  }

  const from = parseEndpoint(raw.from, board, componentsById, `导线 ${raw.id} 的起点`);
  if (!from.ok) return from;
  const to = parseEndpoint(raw.to, board, componentsById, `导线 ${raw.id} 的终点`);
  if (!to.ok) return to;

  return {
    ok: true,
    wire: {
      id: wireId(raw.id),
      from: from.endpoint,
      to: to.endpoint,
      color: raw.color,
      controlPoints,
      ...(raw.label !== undefined ? { label: raw.label } : {}),
    },
  };
}

/**
 * Serializes a CircuitDocument to formatted `.breadtwin.json` text.
 * Encodes `Infinity` maxConnections as `"unlimited"` for lossless JSON round-trips.
 */
export function serializeProject(doc: CircuitDocument): string {
  return JSON.stringify(
    doc,
    (_key, value: unknown) =>
      value === Number.POSITIVE_INFINITY ? UNLIMITED_SERIALIZED : value,
    2,
  );
}

/**
 * Parses and strictly validates `.breadtwin.json` text at the external boundary.
 */
export function parseProjectJson(raw: string): ParseProjectResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "工程文件不是有效的 JSON 格式，请检查文件内容是否完整。" };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: "工程文件顶层必须是一个 JSON 对象。" };
  }

  if (parsed.schemaVersion !== 1) {
    return {
      ok: false,
      error: `不支持的工程文件版本（schemaVersion = ${String(parsed.schemaVersion)}），当前仅支持版本 1。`,
    };
  }

  if (!isNonEmptyString(parsed.layoutId)) {
    return { ok: false, error: "工程文件缺少有效的电路板布局标识 (layoutId)。" };
  }

  const board = getBoardProfile(parsed.layoutId);
  if (!board) {
    return {
      ok: false,
      error: `未识别的电路板布局类型：${parsed.layoutId}。`,
    };
  }

  if (
    parsed.powerRailSplit !== undefined &&
    typeof parsed.powerRailSplit !== "boolean"
  ) {
    return { ok: false, error: "工程文件的 powerRailSplit 字段必须是布尔值。" };
  }

  if (
    parsed.selectedCourseId !== undefined &&
    parsed.selectedCourseId !== null &&
    !isNonEmptyString(parsed.selectedCourseId)
  ) {
    return {
      ok: false,
      error: "工程文件的 selectedCourseId 字段必须是非空字符串或 null。",
    };
  }

  if (!Array.isArray(parsed.components)) {
    return { ok: false, error: "工程文件的 components 字段必须是数组。" };
  }

  if (!Array.isArray(parsed.wires)) {
    return { ok: false, error: "工程文件的 wires 字段必须是数组。" };
  }

  const components: ComponentInstance[] = [];
  const componentsById = new Map<string, ComponentInstance>();

  for (let i = 0; i < parsed.components.length; i += 1) {
    const result = parseComponent(parsed.components[i], i, board);
    if (!result.ok) return result;
    if (componentsById.has(result.component.id)) {
      return {
        ok: false,
        error: `工程文件中存在重复的元件 ID：${result.component.id}。`,
      };
    }
    componentsById.set(result.component.id, result.component);
    components.push(result.component);
  }

  const wires: Wire[] = [];
  const wireIds = new Set<string>();

  for (let i = 0; i < parsed.wires.length; i += 1) {
    const result = parseWire(parsed.wires[i], i, board, componentsById);
    if (!result.ok) return result;
    if (wireIds.has(result.wire.id)) {
      return {
        ok: false,
        error: `工程文件中存在重复的导线 ID：${result.wire.id}。`,
      };
    }
    wireIds.add(result.wire.id);
    wires.push(result.wire);
  }

  const document: CircuitDocument = {
    schemaVersion: 1,
    layoutId: boardId(parsed.layoutId),
    ...(parsed.powerRailSplit !== undefined
      ? { powerRailSplit: parsed.powerRailSplit }
      : {}),
    ...(parsed.selectedCourseId !== undefined
      ? {
          selectedCourseId:
            parsed.selectedCourseId === null
              ? null
              : courseId(parsed.selectedCourseId),
        }
      : {}),
    components,
    wires,
  };

  return { ok: true, document };
}
