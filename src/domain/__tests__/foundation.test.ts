import { describe, expect, it } from "vitest";
import {
  buildBreadboardNodes,
  findNodesBySilkscreen,
  getBoardProfile,
  getNodeById,
  listBoardProfiles,
} from "../plugins/registry";
import { DFR0100_BOARD_ID, DFR0100_UNO_SHIELD } from "../plugins/uno-shield-mini/profile";
import {
  COMPONENT_CATALOG,
  createComponentInstance,
  getLm35ElectricalPins,
  getRgbPinByRole,
  ohmsTo4BandColors,
} from "../components/catalog";
import {
  parseProjectJson,
  serializeProject,
} from "../schema/projectSchema";
import { getTestCircuit } from "../plugins/uno-shield-mini/testCircuits";
import {
  COMPONENT_TYPES,
  componentId,
  courseId,
  nodeId,
  wireId,
  type CircuitDocument,
  type Lm35Component,
  type RgbLedComponent,
} from "../types";

describe("DFR0100 UNO R3 + Shield board profile", () => {
  it("registers DFR0100 board with 170 mini breadboard holes and UNO/Shield pins", () => {
    expect(listBoardProfiles().length).toBeGreaterThanOrEqual(1);
    const board = getBoardProfile(DFR0100_BOARD_ID);
    expect(board).toBe(DFR0100_UNO_SHIELD);

    const bbHoles = DFR0100_UNO_SHIELD.nodes.filter(
      (n) => n.kind === "breadboard-hole",
    );
    const boardPins = DFR0100_UNO_SHIELD.nodes.filter(
      (n) => n.kind === "board-pin",
    );
    expect(bbHoles).toHaveLength(170);
    expect(boardPins).toHaveLength(39);

    const ids = new Set(DFR0100_UNO_SHIELD.nodes.map((n: { id: string }) => n.id));
    expect(ids.size).toBe(DFR0100_UNO_SHIELD.nodes.length);

    const fiveVPins = findNodesBySilkscreen(DFR0100_UNO_SHIELD, "5V");
    expect(fiveVPins).toHaveLength(6);
    expect(fiveVPins.every((p) => p.railGroupId === "bus:5V")).toBe(true);

    const gndPins = findNodesBySilkscreen(DFR0100_UNO_SHIELD, "GND");
    expect(gndPins).toHaveLength(8);
    expect(gndPins.every((p) => p.railGroupId === "bus:GND")).toBe(true);

    const d9 = getNodeById(DFR0100_UNO_SHIELD, nodeId("uno:D9"));
    expect(d9?.capabilities?.signals).toContain("pwm");
    expect(d9?.displayName).toBe("扩展板 数字 9 (~PWM)");

    const d0 = getNodeById(DFR0100_UNO_SHIELD, nodeId("uno:D0"));
    const d1 = getNodeById(DFR0100_UNO_SHIELD, nodeId("uno:D1"));
    expect(d0?.capabilities?.signals).toContain("usb-serial");
    expect(d1?.capabilities?.signals).toContain("usb-serial");

    const c8t3 = getNodeById(DFR0100_UNO_SHIELD, nodeId("bb:c8:t3"));
    const c8b1 = getNodeById(DFR0100_UNO_SHIELD, nodeId("bb:c8:b1"));
    expect(c8t3?.displayName).toBe("迷你面包板 第 8 列 上侧第 3 行");
    expect(c8t3?.railGroupId).toBe("bb:c8:top");
    expect(c8b1?.railGroupId).toBe("bb:c8:bot");
  });

  it("supports reusable breadboard builder with optional split power rails", () => {
    const nodes = buildBreadboardNodes({
      idPrefix: "full",
      labelPrefix: "标准面包板",
      originX: 100,
      topOriginY: 200,
      bottomOriginY: 350,
      pitch: 20,
      cols: 30,
      rowsPerHalf: 5,
      hasPowerRails: true,
      powerRailSplit: true,
      topPowerRailY: { pos: 150, neg: 170 },
    });

    const leftRail = nodes.find((n) => n.id === nodeId("full:rail:top:pos:1"));
    const rightRail = nodes.find((n) => n.id === nodeId("full:rail:top:pos:30"));
    expect(leftRail?.railGroupId).toBe("full:rail:top:pos:left");
    expect(rightRail?.railGroupId).toBe("full:rail:top:pos:right");
  });
});

describe("component catalog and electrical helpers", () => {
  it("computes 4-band resistor colors accurately", () => {
    const r220 = ohmsTo4BandColors(220).map((b) => b.labelZh).join("");
    expect(r220).toBe("红红棕金");

    const r10k = ohmsTo4BandColors(10000).map((b) => b.labelZh).join("");
    expect(r10k).toBe("棕黑橙金");

    const r1k = ohmsTo4BandColors(1000).map((b) => b.labelZh).join("");
    expect(r1k).toBe("棕黑红金");
  });

  it("marks only led, resistor, buzzer, and photodiode as bendable", () => {
    const bendableTypes = COMPONENT_TYPES.filter(
      (t) => COMPONENT_CATALOG[t].bendable,
    );
    expect(bendableTypes).toEqual(["led", "resistor", "buzzer", "photodiode"]);
    for (const type of bendableTypes) {
      expect(COMPONENT_CATALOG[type].maxBendableSpan).toBe(160);
    }
  });

  it("snaps button cleanly across mini breadboard center trench", () => {
    const anchor = getNodeById(DFR0100_UNO_SHIELD, nodeId("bb:c5:t5"));
    expect(anchor).toBeDefined();
    const btn = createComponentInstance(
      "button",
      componentId("btn-1"),
      anchor!.x,
      anchor!.y,
      DFR0100_UNO_SHIELD,
    );
    expect(btn.type).toBe("button");
    if (btn.type === "button") {
      expect(btn.pins.a1.nodeId).toBe(nodeId("bb:c5:t5"));
      expect(btn.pins.a2.nodeId).toBe(nodeId("bb:c7:t5"));
      expect(btn.pins.b1.nodeId).toBe(nodeId("bb:c5:b1"));
      expect(btn.pins.b2.nodeId).toBe(nodeId("bb:c7:b1"));
    }
  });

  it("resolves LM35 VCC/GND pins based on facing without double-flipping rotation", () => {
    const lm35 = createComponentInstance(
      "lm35",
      componentId("lm-1"),
      220,
      204,
      DFR0100_UNO_SHIELD,
    ) as Lm35Component;

    expect(getLm35ElectricalPins(lm35).vccKey).toBe("left");
    expect(getLm35ElectricalPins(lm35).gndKey).toBe("right");

    const backLm35: Lm35Component = { ...lm35, props: { facing: "back" } };
    expect(getLm35ElectricalPins(backLm35).vccKey).toBe("right");
    expect(getLm35ElectricalPins(backLm35).gndKey).toBe("left");

    const rotated180: Lm35Component = { ...lm35, rotation: 180 };
    expect(getLm35ElectricalPins(rotated180).vccKey).toBe("left");
    expect(getLm35ElectricalPins(rotated180).gndKey).toBe("right");
  });

  it("looks up RGB LED pin by logical role", () => {
    const rgb = createComponentInstance(
      "rgb-led",
      componentId("rgb-1"),
      220,
      204,
      DFR0100_UNO_SHIELD,
    ) as RgbLedComponent;

    expect(getRgbPinByRole(rgb, "GND")?.pinKey).toBe("p2");
    expect(getRgbPinByRole(rgb, "R")?.pinKey).toBe("p1");
    expect(getRgbPinByRole(rgb, "G")?.pinKey).toBe("p3");
    expect(getRgbPinByRole(rgb, "B")?.pinKey).toBe("p4");
  });
});

describe("project schema boundary serialization and parsing", () => {
  it("round-trips all 10 component types including unlimited power-supply terminals", () => {
    const components = COMPONENT_TYPES.map((type, idx) =>
      createComponentInstance(
        type,
        componentId(`comp-${idx + 1}`),
        type === "servo" || type === "power-supply" ? 860 : 220,
        type === "servo" ? 180 : type === "power-supply" ? 340 : 204,
        DFR0100_UNO_SHIELD,
      ),
    );

    const psuComp = components.find((c) => c.type === "power-supply")!;
    const servoComp = components.find((c) => c.type === "servo")!;

    const doc: CircuitDocument = {
      schemaVersion: 1,
      layoutId: DFR0100_BOARD_ID,
      selectedCourseId: courseId("week-9-servo"),
      components,
      wires: [
        {
          id: wireId("w-1"),
          from: { kind: "terminal", componentId: servoComp.id, pinKey: "vcc" },
          to: { kind: "terminal", componentId: psuComp.id, pinKey: "pos" },
          color: "red",
          controlPoints: [{ x: 840, y: 260 }],
          label: "舵机电源",
        },
        {
          id: wireId("w-2"),
          from: { kind: "terminal", componentId: psuComp.id, pinKey: "neg" },
          to: { kind: "board-node", nodeId: nodeId("shield:GND_1") },
          color: "black",
          controlPoints: [],
        },
        {
          id: wireId("w-3"),
          from: { kind: "board-node", nodeId: nodeId("uno:D9") },
          to: { kind: "floating", x: 500, y: 150 },
          color: "orange",
          controlPoints: [],
        },
      ],
    };

    const json = serializeProject(doc);
    const parsed = parseProjectJson(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.document).toEqual(doc);
      const parsedPsu = parsed.document.components.find(
        (c) => c.type === "power-supply",
      );
      expect(
        parsedPsu?.type === "power-supply"
          ? parsedPsu.terminals.pos.maxConnections
          : 0,
      ).toBe(Number.POSITIVE_INFINITY);
    }
  });

  it("rejects malformed JSON and invalid board/pin references with Chinese messages", () => {
    const badJson = parseProjectJson("{not-json");
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) expect(badJson.error).toContain("JSON");

    const badVersion = parseProjectJson(
      JSON.stringify({
        schemaVersion: 2,
        layoutId: DFR0100_BOARD_ID,
        components: [],
        wires: [],
      }),
    );
    expect(badVersion.ok).toBe(false);

    const unknownBoard = parseProjectJson(
      JSON.stringify({
        schemaVersion: 1,
        layoutId: "unknown-board",
        components: [],
        wires: [],
      }),
    );
    expect(unknownBoard.ok).toBe(false);

    const unknownNode = parseProjectJson(
      JSON.stringify({
        schemaVersion: 1,
        layoutId: DFR0100_BOARD_ID,
        components: [],
        wires: [
          {
            id: "w1",
            from: { kind: "board-node", nodeId: "nonexistent:pin" },
            to: { kind: "floating", x: 10, y: 10 },
            color: "red",
            controlPoints: [],
          },
        ],
      }),
    );
    expect(unknownNode.ok).toBe(false);
  });

  it("TM19: a project file without layoutId opens on the default UNO layout", () => {
    const tc01 = serializeProject(getTestCircuit("TC01").document);
    const legacy = JSON.stringify({ ...JSON.parse(tc01), layoutId: undefined });
    const parsed = parseProjectJson(legacy);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.document.layoutId).toBe(DFR0100_BOARD_ID);
      expect(parsed.document.components).toHaveLength(2);
    }
  });
});
