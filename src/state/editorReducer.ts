import {
  DFR0100_BOARD_ID,
  DFR0100_UNO_SHIELD,
  getBoardProfile,
} from "../domain/boards/registry";
import { createComponentInstance } from "../domain/components/catalog";
import { analyzeConnectivity } from "../domain/connectivity/analyze";
import { checkCircuit } from "../domain/rules/checkCircuit";
import { getCourseById } from "../domain/courses/dfr0100Courses";
import {
  componentId,
  wireId,
  type CheckReport,
  type CircuitDocument,
  type ComponentId,
  type ComponentInstance,
  type ComponentType,
  type CourseId,
  type Endpoint,
  type ExternalSupplyType,
  type LedColor,
  type NodeId,
  type Point,
  type RgbPinRole,
  type Wire,
  type WireColor,
  type WireId,
} from "../domain/types";
import {
  flipComponentEnds,
  moveBendablePin,
  resolveEndpointPosition,
  rotateComponent90,
  suggestWireColor,
  translateComponent,
} from "./snapping";

export const MAX_UNDO_HISTORY = 100;

export type ActiveTool =
  | { kind: "select" }
  | { kind: "place"; componentType: ComponentType }
  | {
      kind: "wire";
      startEndpoint: Endpoint | null;
      color: WireColor;
      autoColor: boolean;
    };

export type CompareMode = "off" | "side-by-side" | "overlay";
export type ReferenceSource = "course" | "custom";

export interface EditorView {
  zoom: number;
  panX: number;
  panY: number;
  showLabels: boolean;
  showAllNets: boolean;
  autoCheck: boolean;
}

export interface EditorToast {
  id: number;
  kind: "info" | "warning" | "error";
  text: string;
}

export interface EditorState {
  circuit: CircuitDocument;
  past: CircuitDocument[];
  future: CircuitDocument[];
  selectedComponentIds: ComponentId[];
  selectedWireIds: WireId[];
  activeTool: ActiveTool;
  compareMode: CompareMode;
  referenceSource: ReferenceSource;
  customReference: CircuitDocument | null;
  view: EditorView;
  manualReport: CheckReport | null;
  hoveredNodeId: NodeId | null;
  focusedNodeId: NodeId | null;
  focusedIssueId: string | null;
  clipboard: { components: ComponentInstance[]; wires: Wire[] } | null;
  toast: EditorToast | null;
  nextToastId: number;
}

export function createEmptyCircuit(): CircuitDocument {
  return {
    schemaVersion: 1,
    layoutId: DFR0100_BOARD_ID,
    selectedCourseId: null,
    components: [],
    wires: [],
  };
}

export function createInitialEditorState(options?: {
  initialCircuit?: CircuitDocument;
  customReference?: CircuitDocument | null;
  prefs?: Partial<Pick<EditorView, "showLabels" | "showAllNets" | "autoCheck">>;
}): EditorState {
  const circuit = options?.initialCircuit ?? createEmptyCircuit();
  return {
    circuit,
    past: [],
    future: [],
    selectedComponentIds: [],
    selectedWireIds: [],
    activeTool: { kind: "select" },
    compareMode: "off",
    referenceSource: "course",
    customReference: options?.customReference ?? null,
    view: {
      zoom: 1,
      panX: 0,
      panY: 0,
      showLabels: options?.prefs?.showLabels ?? true,
      showAllNets: options?.prefs?.showAllNets ?? false,
      autoCheck: options?.prefs?.autoCheck ?? true,
    },
    manualReport: null,
    hoveredNodeId: null,
    focusedNodeId: null,
    focusedIssueId: null,
    clipboard: null,
    toast: null,
    nextToastId: 1,
  };
}

let uidCounter = 1;
function genComponentId(prefix: string): ComponentId {
  return componentId(`${prefix}-${Date.now().toString(36)}-${uidCounter++}`);
}

function genWireId(): WireId {
  return wireId(`w-${Date.now().toString(36)}-${uidCounter++}`);
}

function pushCircuit(
  state: EditorState,
  nextCircuit: CircuitDocument,
): EditorState {
  const past = [...state.past, state.circuit];
  if (past.length > MAX_UNDO_HISTORY) {
    past.splice(0, past.length - MAX_UNDO_HISTORY);
  }
  return {
    ...state,
    circuit: nextCircuit,
    past,
    future: [],
    focusedIssueId: null,
  };
}

function withToast(
  state: EditorState,
  kind: EditorToast["kind"],
  text: string,
): EditorState {
  return {
    ...state,
    toast: { id: state.nextToastId, kind, text },
    nextToastId: state.nextToastId + 1,
  };
}

export type EditorAction =
  | { type: "SET_TOOL"; tool: ActiveTool }
  | { type: "SET_WIRE_COLOR_PREF"; color: WireColor; autoColor?: boolean }
  | {
      type: "SELECT";
      componentIds: ComponentId[];
      wireIds: WireId[];
      additive?: boolean;
    }
  | { type: "CLEAR_SELECTION" }
  | { type: "PLACE_COMPONENT"; componentType: ComponentType; x: number; y: number }
  | {
      type: "COMMIT_COMPONENT_MOVE";
      componentId: ComponentId;
      dx: number;
      dy: number;
    }
  | {
      type: "MOVE_BENDABLE_PIN";
      componentId: ComponentId;
      pinKey: string;
      x: number;
      y: number;
    }
  | { type: "ROTATE_SELECTED" }
  | { type: "FLIP_SELECTED" }
  | { type: "DELETE_SELECTED" }
  | { type: "ADD_WIRE"; from: Endpoint; to: Endpoint; color?: WireColor }
  | {
      type: "MOVE_WIRE_ENDPOINT";
      wireId: WireId;
      end: "from" | "to";
      endpoint: Endpoint;
    }
  | {
      type: "SET_WIRE_CONTROL_POINTS";
      wireId: WireId;
      controlPoints: Point[];
    }
  | {
      type: "UPDATE_WIRE_PROPS";
      wireId: WireId;
      color?: WireColor;
      label?: string;
    }
  | {
      type: "UPDATE_COMPONENT_PROPS";
      componentId: ComponentId;
      patch: {
        label?: string;
        ohms?: number;
        ledColor?: LedColor;
        rgbPinOrder?: [RgbPinRole, RgbPinRole, RgbPinRole, RgbPinRole];
        lm35Facing?: "front" | "back";
        supplyType?: ExternalSupplyType;
        voltageLabel?: string;
        servoWireColors?: {
          vcc: WireColor;
          gnd: WireColor;
          signal: WireColor;
        };
      };
    }
  | { type: "UNDO" }
  | { type: "REDO" }
  | { type: "COPY_SELECTED" }
  | { type: "PASTE" }
  | { type: "SET_COURSE"; courseId: CourseId | null }
  | { type: "LOAD_CIRCUIT"; circuit: CircuitDocument; notice?: string }
  | { type: "RESET_CIRCUIT" }
  | { type: "SAVE_CUSTOM_REFERENCE" }
  | {
      type: "SET_COMPARE_MODE";
      mode: CompareMode;
      source?: ReferenceSource;
    }
  | { type: "SET_VIEW"; patch: Partial<EditorView> }
  | { type: "FIT_VIEW" }
  | { type: "SET_HOVERED_NODE"; nodeId: NodeId | null }
  | { type: "SET_FOCUSED_NODE"; nodeId: NodeId | null }
  | { type: "FOCUS_ISSUE"; issueId: string | null }
  | { type: "RUN_MANUAL_CHECK" }
  | { type: "SHOW_TOAST"; kind: EditorToast["kind"]; text: string }
  | { type: "DISMISS_TOAST" };

function applyComponentPatch(
  comp: ComponentInstance,
  patch: Extract<EditorAction, { type: "UPDATE_COMPONENT_PROPS" }>["patch"],
): ComponentInstance {
  const baseLabel =
    patch.label !== undefined
      ? patch.label.trim()
        ? { label: patch.label.trim() }
        : {}
      : comp.label
        ? { label: comp.label }
        : {};

  const { label: _oldLabel, ...rest } = comp;
  void _oldLabel;

  switch (comp.type) {
    case "led":
      return {
        ...rest,
        ...baseLabel,
        type: "led",
        pins: comp.pins,
        props: {
          color: patch.ledColor ?? comp.props.color,
        },
      };
    case "resistor":
      return {
        ...rest,
        ...baseLabel,
        type: "resistor",
        pins: comp.pins,
        props: {
          ohms:
            patch.ohms !== undefined && Number.isFinite(patch.ohms) && patch.ohms > 0
              ? Math.round(patch.ohms)
              : comp.props.ohms,
        },
      };
    case "rgb-led":
      return {
        ...rest,
        ...baseLabel,
        type: "rgb-led",
        pins: comp.pins,
        props: {
          pinOrder: patch.rgbPinOrder ?? comp.props.pinOrder,
        },
      };
    case "lm35":
      return {
        ...rest,
        ...baseLabel,
        type: "lm35",
        pins: comp.pins,
        props: {
          facing: patch.lm35Facing ?? comp.props.facing,
        },
      };
    case "potentiometer":
      return {
        ...rest,
        ...baseLabel,
        type: "potentiometer",
        pins: comp.pins,
        props: {
          ohms:
            patch.ohms !== undefined && Number.isFinite(patch.ohms) && patch.ohms > 0
              ? Math.round(patch.ohms)
              : comp.props.ohms,
        },
      };
    case "power-supply": {
      const nextSupply = patch.supplyType ?? comp.props.supplyType;
      const defaultVoltage =
        nextSupply === "regulated-5v"
          ? "5V 2A 稳压"
          : nextSupply === "battery-6xaa"
            ? "6xAA (约 9V)"
            : nextSupply === "battery-9v"
              ? "9V 方块电池"
              : "其他电源";
      return {
        ...rest,
        ...baseLabel,
        type: "power-supply",
        pins: {},
        terminals: comp.terminals,
        props: {
          supplyType: nextSupply,
          voltageLabel:
            patch.voltageLabel !== undefined
              ? patch.voltageLabel
              : patch.supplyType !== undefined
                ? defaultVoltage
                : comp.props.voltageLabel,
        },
      };
    }
    case "servo":
      return {
        ...rest,
        ...baseLabel,
        type: "servo",
        pins: {},
        terminals: comp.terminals,
        props: {
          ...comp.props,
          wireColors: patch.servoWireColors ?? comp.props.wireColors,
        },
      };
    default:
      return {
        ...rest,
        ...baseLabel,
      } as ComponentInstance;
  }
}

export function editorReducer(
  state: EditorState,
  action: EditorAction,
): EditorState {
  const board = getBoardProfile(state.circuit.layoutId) ?? DFR0100_UNO_SHIELD;

  switch (action.type) {
    case "SET_TOOL":
      return { ...state, activeTool: action.tool };

    case "SET_WIRE_COLOR_PREF":
      return {
        ...state,
        activeTool:
          state.activeTool.kind === "wire"
            ? {
                ...state.activeTool,
                color: action.color,
                autoColor: action.autoColor ?? false,
              }
            : {
                kind: "wire",
                startEndpoint: null,
                color: action.color,
                autoColor: action.autoColor ?? false,
              },
      };

    case "SELECT":
      if (action.additive) {
        const compSet = new Set(state.selectedComponentIds);
        for (const id of action.componentIds) {
          if (compSet.has(id)) compSet.delete(id);
          else compSet.add(id);
        }
        const wireSet = new Set(state.selectedWireIds);
        for (const id of action.wireIds) {
          if (wireSet.has(id)) wireSet.delete(id);
          else wireSet.add(id);
        }
        return {
          ...state,
          selectedComponentIds: Array.from(compSet),
          selectedWireIds: Array.from(wireSet),
        };
      }
      return {
        ...state,
        selectedComponentIds: action.componentIds,
        selectedWireIds: action.wireIds,
      };

    case "CLEAR_SELECTION":
      return {
        ...state,
        selectedComponentIds: [],
        selectedWireIds: [],
        focusedNodeId: null,
        focusedIssueId: null,
      };

    case "PLACE_COMPONENT": {
      const id = genComponentId(action.componentType);
      const created = createComponentInstance(
        action.componentType,
        id,
        action.x,
        action.y,
        board,
      );
      const graph = analyzeConnectivity(board, state.circuit);
      // Verify single-hole occupancy before committing placement
      const check = translateComponent(board, graph, created, 0, 0, true);
      if (check.blocked) {
        return withToast(
          state,
          "warning",
          `${check.blockedNodeName ?? "目标孔位"}已被占用，每个孔只能插一个引脚或导线。`,
        );
      }
      const nextCircuit: CircuitDocument = {
        ...state.circuit,
        components: [...state.circuit.components, check.component],
      };
      return {
        ...pushCircuit(state, nextCircuit),
        selectedComponentIds: [id],
        selectedWireIds: [],
        activeTool: { kind: "select" },
      };
    }

    case "COMMIT_COMPONENT_MOVE": {
      const target = state.circuit.components.find(
        (c) => c.id === action.componentId,
      );
      if (!target) return state;
      const graph = analyzeConnectivity(board, state.circuit);
      const moved = translateComponent(
        board,
        graph,
        target,
        action.dx,
        action.dy,
        true,
      );
      if (moved.blocked) {
        return withToast(
          state,
          "warning",
          `${moved.blockedNodeName ?? "目标孔位"}已被占用，已恢复原位。`,
        );
      }
      const nextCircuit: CircuitDocument = {
        ...state.circuit,
        components: state.circuit.components.map((c) =>
          c.id === action.componentId ? moved.component : c,
        ),
      };
      return pushCircuit(state, nextCircuit);
    }

    case "MOVE_BENDABLE_PIN": {
      const target = state.circuit.components.find(
        (c) => c.id === action.componentId,
      );
      if (!target) return state;
      const graph = analyzeConnectivity(board, state.circuit);
      const moved = moveBendablePin(
        board,
        graph,
        target,
        action.pinKey,
        action.x,
        action.y,
      );
      if (moved.blocked) {
        return withToast(
          state,
          "warning",
          `${moved.blockedNodeName ?? "无法移动到该孔位"}。`,
        );
      }
      const nextCircuit: CircuitDocument = {
        ...state.circuit,
        components: state.circuit.components.map((c) =>
          c.id === action.componentId ? moved.component : c,
        ),
      };
      return pushCircuit(state, nextCircuit);
    }

    case "ROTATE_SELECTED": {
      if (state.selectedComponentIds.length === 0) return state;
      const graph = analyzeConnectivity(board, state.circuit);
      let blockedMsg: string | undefined;
      const updatedComponents = state.circuit.components.map((comp) => {
        if (!state.selectedComponentIds.includes(comp.id)) return comp;
        const rotated = rotateComponent90(board, graph, comp);
        if (rotated.blocked) {
          blockedMsg = `${rotated.blockedNodeName ?? "目标孔位"}已被占用，无法旋转。`;
          return comp;
        }
        return rotated.component;
      });
      if (blockedMsg) {
        return withToast(state, "warning", blockedMsg);
      }
      return pushCircuit(state, {
        ...state.circuit,
        components: updatedComponents,
      });
    }

    case "FLIP_SELECTED": {
      if (state.selectedComponentIds.length === 0) return state;
      const updatedComponents = state.circuit.components.map((comp) =>
        state.selectedComponentIds.includes(comp.id)
          ? flipComponentEnds(comp)
          : comp,
      );
      return pushCircuit(state, {
        ...state.circuit,
        components: updatedComponents,
      });
    }

    case "DELETE_SELECTED": {
      if (
        state.selectedComponentIds.length === 0 &&
        state.selectedWireIds.length === 0
      ) {
        return state;
      }
      const delCompIds = new Set(state.selectedComponentIds);
      const delWireIds = new Set(state.selectedWireIds);

      // Breadboard components leave breadboard wires untouched; terminal components
      // detach attached wires into floating endpoints so the user sees G01 and can undo cleanly.
      const nextWires: Wire[] = [];
      for (const wire of state.circuit.wires) {
        if (delWireIds.has(wire.id)) continue;
        let nextFrom = wire.from;
        let nextTo = wire.to;
        if (
          wire.from.kind === "terminal" &&
          delCompIds.has(wire.from.componentId)
        ) {
          const pos = resolveEndpointPosition(
            board,
            state.circuit.components,
            wire.from,
          );
          nextFrom = { kind: "floating", x: pos.x, y: pos.y };
        }
        if (
          wire.to.kind === "terminal" &&
          delCompIds.has(wire.to.componentId)
        ) {
          const pos = resolveEndpointPosition(
            board,
            state.circuit.components,
            wire.to,
          );
          nextTo = { kind: "floating", x: pos.x, y: pos.y };
        }
        nextWires.push({ ...wire, from: nextFrom, to: nextTo });
      }

      const nextCircuit: CircuitDocument = {
        ...state.circuit,
        components: state.circuit.components.filter(
          (c) => !delCompIds.has(c.id),
        ),
        wires: nextWires,
      };
      return {
        ...pushCircuit(state, nextCircuit),
        selectedComponentIds: [],
        selectedWireIds: [],
      };
    }

    case "ADD_WIRE": {
      const graph = analyzeConnectivity(board, state.circuit);
      // Reject inserting into occupied single-connection board-node or servo terminal
      const checkEndpointOccupied = (ep: Endpoint): string | null => {
        if (ep.kind === "board-node") {
          const node = board.nodes.find((n) => n.id === ep.nodeId);
          if (!node) return "未知孔位";
          const occ = graph.nodeOccupancy.get(ep.nodeId) ?? [];
          if (occ.length >= node.maxConnections) {
            return `${node.displayName} 已被占用`;
          }
        } else if (ep.kind === "terminal") {
          const key = `${ep.componentId}:${ep.pinKey}`;
          const term = graph.terminalOccupancy.get(key);
          if (
            term &&
            Number.isFinite(term.maxConnections) &&
            term.occupants.length >= term.maxConnections
          ) {
            return `该接线端已达到最大连线数`;
          }
        }
        return null;
      };

      const errFrom = checkEndpointOccupied(action.from);
      const errTo = checkEndpointOccupied(action.to);
      if (errFrom || errTo) {
        return withToast(
          state,
          "warning",
          `${errFrom ?? errTo}，每个孔位只能插一根导线或引脚。`,
        );
      }

      const autoSuggested = suggestWireColor(
        board,
        state.circuit.components,
        graph,
        action.from,
      );
      const resolvedColor =
        action.color ??
        (state.activeTool.kind === "wire" && !state.activeTool.autoColor
          ? state.activeTool.color
          : autoSuggested);

      const newWire: Wire = {
        id: genWireId(),
        from: action.from,
        to: action.to,
        color: resolvedColor,
        controlPoints: [],
      };
      const nextCircuit: CircuitDocument = {
        ...state.circuit,
        wires: [...state.circuit.wires, newWire],
      };
      return {
        ...pushCircuit(state, nextCircuit),
        selectedComponentIds: [],
        selectedWireIds: [newWire.id],
      };
    }

    case "MOVE_WIRE_ENDPOINT": {
      const graph = analyzeConnectivity(board, state.circuit);
      if (action.endpoint.kind === "board-node") {
        const targetNodeId = action.endpoint.nodeId;
        const node = board.nodes.find((n) => n.id === targetNodeId);
        if (node) {
          const occ = (graph.nodeOccupancy.get(node.id) ?? []).filter(
            (o) =>
              !(
                o.kind === "wire" &&
                o.wireId === action.wireId &&
                o.end === action.end
              ),
          );
          if (occ.length >= node.maxConnections) {
            return withToast(
              state,
              "warning",
              `${node.displayName} 已被占用，不能插入第二根线。`,
            );
          }
        }
      }
      const nextCircuit: CircuitDocument = {
        ...state.circuit,
        wires: state.circuit.wires.map((w) =>
          w.id === action.wireId ? { ...w, [action.end]: action.endpoint } : w,
        ),
      };
      return pushCircuit(state, nextCircuit);
    }

    case "SET_WIRE_CONTROL_POINTS": {
      const nextCircuit: CircuitDocument = {
        ...state.circuit,
        wires: state.circuit.wires.map((w) =>
          w.id === action.wireId
            ? { ...w, controlPoints: action.controlPoints }
            : w,
        ),
      };
      return pushCircuit(state, nextCircuit);
    }

    case "UPDATE_WIRE_PROPS": {
      const nextCircuit: CircuitDocument = {
        ...state.circuit,
        wires: state.circuit.wires.map((w) => {
          if (w.id !== action.wireId) return w;
          const { label: _old, ...rest } = w;
          void _old;
          const nextLabel =
            action.label !== undefined
              ? action.label.trim()
                ? { label: action.label.trim() }
                : {}
              : w.label
                ? { label: w.label }
                : {};
          return {
            ...rest,
            ...nextLabel,
            color: action.color ?? w.color,
          };
        }),
      };
      return pushCircuit(state, nextCircuit);
    }

    case "UPDATE_COMPONENT_PROPS": {
      const nextCircuit: CircuitDocument = {
        ...state.circuit,
        components: state.circuit.components.map((c) =>
          c.id === action.componentId
            ? applyComponentPatch(c, action.patch)
            : c,
        ),
      };
      return pushCircuit(state, nextCircuit);
    }

    case "UNDO": {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1]!;
      return {
        ...state,
        circuit: previous,
        past: state.past.slice(0, -1),
        future: [state.circuit, ...state.future].slice(0, MAX_UNDO_HISTORY),
        selectedComponentIds: [],
        selectedWireIds: [],
      };
    }

    case "REDO": {
      if (state.future.length === 0) return state;
      const next = state.future[0]!;
      return {
        ...state,
        circuit: next,
        past: [...state.past, state.circuit].slice(-MAX_UNDO_HISTORY),
        future: state.future.slice(1),
        selectedComponentIds: [],
        selectedWireIds: [],
      };
    }

    case "COPY_SELECTED": {
      const comps = state.circuit.components.filter((c) =>
        state.selectedComponentIds.includes(c.id),
      );
      const wires = state.circuit.wires.filter((w) =>
        state.selectedWireIds.includes(w.id),
      );
      if (comps.length === 0 && wires.length === 0) return state;
      return withToast(
        { ...state, clipboard: { components: comps, wires } },
        "info",
        `已复制 ${comps.length} 个元件、${wires.length} 根导线。`,
      );
    }

    case "PASTE": {
      if (!state.clipboard) return state;
      const graph = analyzeConnectivity(board, state.circuit);
      const pastedComps: ComponentInstance[] = [];
      for (const orig of state.clipboard.components) {
        const cloned: ComponentInstance = {
          ...JSON.parse(JSON.stringify(orig)),
          id: genComponentId(orig.type),
        };
        const shifted = translateComponent(board, graph, cloned, 22, 22, true);
        pastedComps.push(
          shifted.blocked
            ? translateComponent(board, graph, cloned, 44, 44, false).component
            : shifted.component,
        );
      }
      const nextCircuit: CircuitDocument = {
        ...state.circuit,
        components: [...state.circuit.components, ...pastedComps],
      };
      return {
        ...pushCircuit(state, nextCircuit),
        selectedComponentIds: pastedComps.map((c) => c.id),
        selectedWireIds: [],
      };
    }

    case "SET_COURSE":
      return {
        ...state,
        circuit: {
          ...state.circuit,
          selectedCourseId: action.courseId,
        },
        referenceSource: action.courseId ? "course" : state.referenceSource,
      };

    case "LOAD_CIRCUIT": {
      const nextState = pushCircuit(state, action.circuit);
      const cleaned: EditorState = {
        ...nextState,
        selectedComponentIds: [],
        selectedWireIds: [],
        focusedNodeId: null,
        focusedIssueId: null,
      };
      return action.notice ? withToast(cleaned, "info", action.notice) : cleaned;
    }

    case "RESET_CIRCUIT": {
      const next = pushCircuit(state, createEmptyCircuit());
      return withToast(
        {
          ...next,
          selectedComponentIds: [],
          selectedWireIds: [],
          focusedNodeId: null,
          focusedIssueId: null,
        },
        "info",
        "已清空画布。",
      );
    }

    case "SAVE_CUSTOM_REFERENCE":
      return withToast(
        {
          ...state,
          customReference: JSON.parse(JSON.stringify(state.circuit)) as CircuitDocument,
          referenceSource: "custom",
        },
        "info",
        "已将当前电路保存为“我的参考电路”。",
      );

    case "SET_COMPARE_MODE":
      return {
        ...state,
        compareMode: action.mode,
        referenceSource: action.source ?? state.referenceSource,
      };

    case "SET_VIEW":
      return {
        ...state,
        view: { ...state.view, ...action.patch },
      };

    case "FIT_VIEW":
      return {
        ...state,
        view: { ...state.view, zoom: 1, panX: 0, panY: 0 },
      };

    case "SET_HOVERED_NODE":
      return { ...state, hoveredNodeId: action.nodeId };

    case "SET_FOCUSED_NODE":
      return {
        ...state,
        focusedNodeId:
          state.focusedNodeId === action.nodeId ? null : action.nodeId,
      };

    case "FOCUS_ISSUE":
      return { ...state, focusedIssueId: action.issueId };

    case "RUN_MANUAL_CHECK": {
      const course = getCourseById(state.circuit.selectedCourseId);
      const report = checkCircuit(board, state.circuit, course?.ruleContext);
      return { ...state, manualReport: report };
    }

    case "SHOW_TOAST":
      return withToast(state, action.kind, action.text);

    case "DISMISS_TOAST":
      return { ...state, toast: null };
  }
}
