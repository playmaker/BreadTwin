import { describe, expect, it } from "vitest";
import { DFR0100_UNO_SHIELD } from "../../domain/plugins/uno-shield-mini/profile";
import { getNodeById } from "../../domain/plugins/registry";
import { boardId, nodeId } from "../../domain/types";
import {
  createInitialEditorState,
  editorReducer,
  MAX_UNDO_HISTORY,
} from "../editorReducer";

describe("editorReducer state machine and snapping", () => {
  it("supports placing components, magnetic snapping, rejecting occupied holes, and 50+ undo/redo steps", () => {
    let state = createInitialEditorState();
    const c4t2 = getNodeById(DFR0100_UNO_SHIELD, nodeId("bb:c4:t2"))!;

    state = editorReducer(state, {
      type: "PLACE_COMPONENT",
      componentType: "led",
      x: c4t2.x + 3,
      y: c4t2.y - 2,
    });
    expect(state.circuit.components).toHaveLength(1);
    const led = state.circuit.components[0]!;
    expect(led.type).toBe("led");
    if (led.type === "led") {
      expect(led.pins.anode.nodeId).toBe(nodeId("bb:c4:t2"));
      expect(led.pins.cathode.nodeId).toBe(nodeId("bb:c5:t2"));
    }

    const beforeCount = state.circuit.components.length;
    state = editorReducer(state, {
      type: "PLACE_COMPONENT",
      componentType: "led",
      x: c4t2.x,
      y: c4t2.y,
    });
    expect(state.circuit.components).toHaveLength(beforeCount);
    expect(state.toast?.kind).toBe("warning");

    state = editorReducer(state, { type: "FLIP_SELECTED" });
    const flipped = state.circuit.components[0]!;
    if (flipped.type === "led") {
      expect(flipped.pins.anode.nodeId).toBe(nodeId("bb:c5:t2"));
      expect(flipped.pins.cathode.nodeId).toBe(nodeId("bb:c4:t2"));
    }

    const c7t2 = getNodeById(DFR0100_UNO_SHIELD, nodeId("bb:c7:t2"))!;
    state = editorReducer(state, {
      type: "MOVE_BENDABLE_PIN",
      componentId: flipped.id,
      pinKey: "anode",
      x: c7t2.x,
      y: c7t2.y,
    });
    const bent = state.circuit.components[0]!;
    if (bent.type === "led") {
      expect(bent.pins.anode.nodeId).toBe(nodeId("bb:c7:t2"));
      expect(bent.pins.cathode.nodeId).toBe(nodeId("bb:c4:t2"));
    }

    for (let i = 0; i < 60; i++) {
      state = editorReducer(state, {
        type: "UPDATE_COMPONENT_PROPS",
        componentId: bent.id,
        patch: { label: `LED-${i}` },
      });
    }
    expect(state.past.length).toBeGreaterThanOrEqual(55);
    expect(state.past.length).toBeLessThanOrEqual(MAX_UNDO_HISTORY);

    for (let i = 0; i < 60; i++) {
      state = editorReducer(state, { type: "UNDO" });
    }
    expect(state.circuit.components[0]?.label).toBeUndefined();

    state = editorReducer(state, { type: "REDO" });
    expect(state.circuit.components[0]?.label).toBe("LED-0");
  });

  it("auto-selects wire colors by starting node and converts wires to floating when deleting a terminal component", () => {
    let state = createInitialEditorState();
    state = editorReducer(state, {
      type: "PLACE_COMPONENT",
      componentType: "power-supply",
      x: 860,
      y: 360,
    });
    const psu = state.circuit.components[0]!;

    state = editorReducer(state, {
      type: "ADD_WIRE",
      from: { kind: "terminal", componentId: psu.id, pinKey: "neg" },
      to: { kind: "board-node", nodeId: nodeId("shield:GND_1") },
    });
    expect(state.circuit.wires).toHaveLength(1);
    expect(state.circuit.wires[0]?.color).toBe("black");

    state = editorReducer(state, {
      type: "ADD_WIRE",
      from: { kind: "terminal", componentId: psu.id, pinKey: "neg" },
      to: { kind: "board-node", nodeId: nodeId("bb:c10:b5") },
    });
    expect(state.circuit.wires).toHaveLength(2);

    state = editorReducer(state, {
      type: "SELECT",
      componentIds: [psu.id],
      wireIds: [],
    });
    state = editorReducer(state, { type: "DELETE_SELECTED" });
    expect(state.circuit.components).toHaveLength(0);
    expect(state.circuit.wires).toHaveLength(2);
    expect(state.circuit.wires[0]?.from.kind).toBe("floating");

    state = editorReducer(state, { type: "UNDO" });
    expect(state.circuit.components).toHaveLength(1);
    expect(state.circuit.wires[0]?.from.kind).toBe("terminal");

    state = editorReducer(state, {
      type: "SELECT",
      componentIds: [psu.id],
      wireIds: [],
    });
    state = editorReducer(state, { type: "COPY_SELECTED" });
    state = editorReducer(state, { type: "PASTE" });
    const pastedPsu = state.circuit.components[1];
    expect(pastedPsu?.type).toBe("power-supply");
    if (pastedPsu?.type === "power-supply") {
      expect(pastedPsu.terminals.pos.maxConnections).toBe(Number.POSITIVE_INFINITY);
      expect(pastedPsu.terminals.neg.maxConnections).toBe(Number.POSITIVE_INFINITY);
    }

    state = editorReducer(state, { type: "SAVE_CUSTOM_REFERENCE" });
    const refPsu = state.customReference?.components[0];
    if (refPsu?.type === "power-supply") {
      expect(refPsu.terminals.neg.maxConnections).toBe(Number.POSITIVE_INFINITY);
    }

    state = editorReducer(state, {
      type: "PLACE_COMPONENT",
      componentType: "servo",
      x: 860,
      y: 165,
    });
    const servo = state.circuit.components.find((c) => c.type === "servo")!;
    state = editorReducer(state, {
      type: "ADD_WIRE",
      from: { kind: "terminal", componentId: servo.id, pinKey: "signal" },
      to: { kind: "board-node", nodeId: nodeId("uno:D9") },
    });
    const extraWire = state.circuit.wires[0]!;
    const beforeEndpoint = extraWire.to;
    state = editorReducer(state, {
      type: "MOVE_WIRE_ENDPOINT",
      wireId: extraWire.id,
      end: "to",
      endpoint: { kind: "terminal", componentId: servo.id, pinKey: "signal" },
    });
    expect(state.circuit.wires.find((w) => w.id === extraWire.id)?.to).toEqual(beforeEndpoint);
    expect(state.toast?.kind).toBe("warning");
  });

  it("TM20: switching layout on a non-empty canvas requires confirmation, then clears and applies the new board", () => {
    let state = createInitialEditorState();
    state = editorReducer(state, { type: "PLACE_COMPONENT", componentType: "led", x: 396, y: 446 });
    expect(state.circuit.components).toHaveLength(1);

    state = editorReducer(state, { type: "REQUEST_SWITCH_LAYOUT", layoutId: boardId("microbit-v2-mbt0009") });
    expect(state.pendingLayoutSwitch).toBe("microbit-v2-mbt0009");
    expect(state.circuit.layoutId).toBe("dfr0100-uno-shield");
    expect(state.circuit.components).toHaveLength(1);

    state = editorReducer(state, { type: "CANCEL_SWITCH_LAYOUT" });
    expect(state.pendingLayoutSwitch).toBeNull();
    expect(state.circuit.components).toHaveLength(1);

    state = editorReducer(state, { type: "REQUEST_SWITCH_LAYOUT", layoutId: boardId("microbit-v2-mbt0009") });
    state = editorReducer(state, { type: "CONFIRM_SWITCH_LAYOUT" });
    expect(state.circuit.layoutId).toBe("microbit-v2-mbt0009");
    expect(state.circuit.components).toHaveLength(0);
    expect(state.pendingLayoutSwitch).toBeNull();

    state = editorReducer(state, { type: "UNDO" });
    expect(state.circuit.layoutId).toBe("dfr0100-uno-shield");
    expect(state.circuit.components).toHaveLength(1);
  });

  it("switching layout on an empty canvas applies immediately without a confirmation", () => {
    let state = createInitialEditorState();
    state = editorReducer(state, { type: "REQUEST_SWITCH_LAYOUT", layoutId: boardId("microbit-v2-mbt0009") });
    expect(state.pendingLayoutSwitch).toBeNull();
    expect(state.circuit.layoutId).toBe("microbit-v2-mbt0009");
  });
});
