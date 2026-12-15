import { DEFAULT_BOARD_ID, getBoardCheckOptions, getBoardProfile, getCourseById } from "../domain/plugins/registry";
import { createComponentInstance } from "../domain/components/catalog";
import { analyzeConnectivity } from "../domain/connectivity/analyze";
import { checkCircuit } from "../domain/rules/checkCircuit";
import {
  type BoardId,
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
  checkEndpointOccupancyError,
  flipComponentEnds,
  moveBendablePin,
  resolveEndpointPosition,
  rotateComponent90,
  suggestWireColor,
  translateComponent,
  validateComponentPlacement,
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
  pendingLayoutSwitch: BoardId | null;
  toast: EditorToast | null;
  nextToastId: number;
}

export function createEmptyCircuit(): CircuitDocument {
  return {
    schemaVersion: 1,
    layoutId: DEFAULT_BOARD_ID,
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
    pendingLayoutSwitch: null,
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
  | { type: "REQUEST_SWITCH_LAYOUT"; layoutId: BoardId }
  | { type: "CONFIRM_SWITCH_LAYOUT" }
  | { type: "CANCEL_SWITCH_LAYOUT" }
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

function withOptionalLabel<T extends { label?: string }>(
  item: T,
  nextLabel: string | undefined,
): T {
  const copy = { ...item };
  if (nextLabel === undefined) return copy;
  const trimmed = nextLabel.trim();
  if (trimmed) {
    copy.label = trimmed;
  } else {
    delete copy.label;
  }
  return copy;
}

function detachDeletedTerminalWires(
  board: ReturnType<typeof getBoardProfile> & object,
  components: readonly ComponentInstance[],
  wires: readonly Wire[],
  deletedCompIds: ReadonlySet<ComponentId>,
  deletedWireIds: ReadonlySet<WireId>,
): Wire[] {
  const nextWires: Wire[] = [];
  for (const wire of wires) {
    if (deletedWireIds.has(wire.id)) continue;
    let nextFrom = wire.from;
    let nextTo = wire.to;
    if (
      wire.from.kind === "terminal" &&
      deletedCompIds.has(wire.from.componentId)
    ) {
      const pos = resolveEndpointPosition(board, components, wire.from);
      nextFrom = { kind: "floating", x: pos.x, y: pos.y };
    }
    if (
      wire.to.kind === "terminal" &&
      deletedCompIds.has(wire.to.componentId)
    ) {
      const pos = resolveEndpointPosition(board, components, wire.to);
      nextTo = { kind: "floating", x: pos.x, y: pos.y };
    }
    nextWires.push({ ...wire, from: nextFrom, to: nextTo });
  }
  return nextWires;
}

function applyComponentPatch(
  comp: ComponentInstance,
  patch: Extract<EditorAction, { type: "UPDATE_COMPONENT_PROPS" }>["patch"],
): ComponentInstance {
  const labeled = withOptionalLabel(comp, patch.label);

  switch (labeled.type) {
    case "led":
      return {
        ...labeled,
        props: {
          color: patch.ledColor ?? labeled.props.color,
        },
      };
    case "resistor":
      return {
        ...labeled,
        props: {
          ohms:
            patch.ohms !== undefined && Number.isFinite(patch.ohms) && patch.ohms > 0
              ? Math.round(patch.ohms)
              : labeled.props.ohms,
        },
      };
    case "rgb-led":
      return {
        ...labeled,
        props: {
          pinOrder: patch.rgbPinOrder ?? labeled.props.pinOrder,
        },
      };
    case "lm35":
      return {
        ...labeled,
        props: {
          facing: patch.lm35Facing ?? labeled.props.facing,
        },
      };
    case "potentiometer":
      return {
        ...labeled,
        props: {
          ohms:
            patch.ohms !== undefined && Number.isFinite(patch.ohms) && patch.ohms > 0
              ? Math.round(patch.ohms)
              : labeled.props.ohms,
        },
      };
    case "power-supply": {
      const nextSupply = patch.supplyType ?? labeled.props.supplyType;
      const defaultVoltage =
        nextSupply === "regulated-5v"
          ? "5V 2A 稳压"
          : nextSupply === "battery-6xaa"
            ? "6xAA (约 9V)"
            : nextSupply === "battery-9v"
              ? "9V 方块电池"
              : "其他电源";
      return {
        ...labeled,
        props: {
          supplyType: nextSupply,
          voltageLabel:
            patch.voltageLabel !== undefined
              ? patch.voltageLabel
              : patch.supplyType !== undefined
                ? defaultVoltage
                : labeled.props.voltageLabel,
        },
      };
    }
    case "servo":
      return {
        ...labeled,
        props: {
          ...labeled.props,
          wireColors: patch.servoWireColors ?? labeled.props.wireColors,
        },
      };
    default:
      return labeled;
  }
}

function applyLayoutSwitch(state: EditorState, layoutId: BoardId): EditorState {
  const next: EditorState = {
    ...pushCircuit(state, { ...createEmptyCircuit(), layoutId }),
    selectedComponentIds: [],
    selectedWireIds: [],
    focusedNodeId: null,
    focusedIssueId: null,
    referenceSource: "course",
  };
  return next;
}

export function editorReducer(
  state: EditorState,
  action: EditorAction,
): EditorState {
  const board = getBoardProfile(state.circuit.layoutId) ?? getBoardProfile(DEFAULT_BOARD_ID)!;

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
      const check = validateComponentPlacement(board, graph, created);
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
      const nextWires = detachDeletedTerminalWires(
        board,
        state.circuit.components,
        state.circuit.wires,
        delCompIds,
        delWireIds,
      );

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
      const errFrom = checkEndpointOccupancyError(board, graph, action.from);
      const errTo = checkEndpointOccupancyError(board, graph, action.to);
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
      const occupancyErr = checkEndpointOccupancyError(
        board,
        graph,
        action.endpoint,
        { wireId: action.wireId, wireEnd: action.end },
      );
      if (occupancyErr) {
        return withToast(
          state,
          "warning",
          `${occupancyErr}，不能插入第二根线。`,
        );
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
        wires: state.circuit.wires.map((w) =>
          w.id === action.wireId
            ? {
                ...withOptionalLabel(w, action.label),
                color: action.color ?? w.color,
              }
            : w,
        ),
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
          ...structuredClone(orig),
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

    case "REQUEST_SWITCH_LAYOUT": {
      if (action.layoutId === state.circuit.layoutId) return state;
      const hasContent =
        state.circuit.components.length > 0 || state.circuit.wires.length > 0;
      if (!hasContent) return applyLayoutSwitch(state, action.layoutId);
      return { ...state, pendingLayoutSwitch: action.layoutId };
    }

    case "CONFIRM_SWITCH_LAYOUT": {
      if (!state.pendingLayoutSwitch) return state;
      const next = applyLayoutSwitch(state, state.pendingLayoutSwitch);
      return withToast(
        { ...next, pendingLayoutSwitch: null },
        "info",
        `已切换布局为「${getBoardProfile(state.pendingLayoutSwitch)?.shortName ?? ""}」，画布已清空。`,
      );
    }

    case "CANCEL_SWITCH_LAYOUT":
      return { ...state, pendingLayoutSwitch: null };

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
          customReference: structuredClone(state.circuit),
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
      const report = checkCircuit(board, state.circuit, {
        course: course?.ruleContext,
        ...getBoardCheckOptions(state.circuit.layoutId),
      });
      return { ...state, manualReport: report };
    }

    case "SHOW_TOAST":
      return withToast(state, action.kind, action.text);

    case "DISMISS_TOAST":
      return { ...state, toast: null };
  }
}
