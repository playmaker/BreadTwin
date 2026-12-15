import { describe, expect, it } from "vitest";
import { DFR0100_BOARD_ID, DFR0100_UNO_SHIELD } from "../plugins/uno-shield-mini/profile";
import { getBoardCheckOptions } from "../plugins/registry";
import {
  analyzeConnectivity,
  getNetForNode,
  getNetForPin,
} from "../connectivity/analyze";
import {
  boardEp,
  DFR0100_COURSES,
  makeButton,
  makeLed,
  makePowerSupply,
  makeResistor,
  makeServo,
  makeWire,
  termEp,
} from "../plugins/uno-shield-mini/courses";
import { getTestCircuit, UNO_TEST_CIRCUITS as TEST_CIRCUITS } from "../plugins/uno-shield-mini/testCircuits";
import { analyzeAndCheck, checkCircuit } from "../rules/checkCircuit";
import {
  boardId,
  componentId,
  nodeId,
  type BoardProfile,
  type CircuitDocument,
} from "../types";

function ruleIds(doc: CircuitDocument, course?: (typeof DFR0100_COURSES)[number]["ruleContext"]) {
  const report = checkCircuit(DFR0100_UNO_SHIELD, doc, { course, ...getBoardCheckOptions(DFR0100_UNO_SHIELD.id) });
  return {
    report,
    ids: report.issues.map((i: { ruleId: string }) => i.ruleId),
  };
}

describe("BreadTwin requirements TC01-TC22 automated verification", () => {
  it("contains all 22 test circuits TC01 through TC22", () => {
    expect(TEST_CIRCUITS).toHaveLength(22);
  });

  it("TC01: valid LED circuit has zero errors/warnings and accurate nets", () => {
    const tc = getTestCircuit("TC01").document;
    const { graph, report } = analyzeAndCheck(DFR0100_UNO_SHIELD, tc, getBoardCheckOptions(DFR0100_UNO_SHIELD.id));
    expect(report.counts.error).toBe(0);
    expect(report.counts.warning).toBe(0);

    const netD13 = getNetForNode(graph, nodeId("uno:D13"))?.id;
    const netResA = getNetForPin(graph, componentId("r1"), "a")?.id;
    const netResB = getNetForPin(graph, componentId("r1"), "b")?.id;
    const netAnode = getNetForPin(graph, componentId("led1"), "anode")?.id;
    const netCathode = getNetForPin(graph, componentId("led1"), "cathode")?.id;
    const netGnd = getNetForNode(graph, nodeId("shield:GND_1"))?.id;

    expect(netD13).toBe(netResA);
    expect(netResB).toBe(netAnode);
    expect(netCathode).toBe(netGnd);
    expect(netResA).not.toBe(netResB);
  });

  it("TC02: LED without resistor triggers error L01", () => {
    const { ids, report } = ruleIds(getTestCircuit("TC02").document);
    expect(ids).toContain("L01");
    expect(report.issues.find((i) => i.ruleId === "L01")?.severity).toBe("error");
  });

  it("TC03: reversed LED triggers error L04", () => {
    const { ids, report } = ruleIds(getTestCircuit("TC03").document);
    expect(ids).toContain("L04");
    expect(report.issues.find((i) => i.ruleId === "L04")?.severity).toBe("error");
  });

  it("TC04: resistor pins in same half-row triggers error G02 identifying the resistor", () => {
    const { report } = ruleIds(getTestCircuit("TC04").document);
    const g02 = report.issues.find((i) => i.ruleId === "G02");
    expect(g02?.severity).toBe("error");
    expect(g02?.targetComponentIds).toContain(componentId("r1"));
  });

  it("TC05: missing GND triggers error G06", () => {
    const { ids, report } = ruleIds(getTestCircuit("TC05").document);
    expect(ids).toContain("G06");
    expect(report.issues.find((i) => i.ruleId === "G06")?.severity).toBe("error");
  });

  it("TC06: 5V shorted to GND via same half-row triggers error G04", () => {
    const { ids, report } = ruleIds(getTestCircuit("TC06").document);
    expect(ids).toContain("G04");
    expect(report.issues.find((i) => i.ruleId === "G04")?.severity).toBe("error");
  });

  it("TC07: 47 ohm LED resistor (<100 ohm) triggers error L02", () => {
    const { ids, report } = ruleIds(getTestCircuit("TC07").document);
    expect(ids).toContain("L02");
    expect(report.issues.find((i) => i.ruleId === "L02")?.severity).toBe("error");
  });

  it("TC08: 10k ohm LED resistor triggers warning L03", () => {
    const { ids, report } = ruleIds(getTestCircuit("TC08").document);
    expect(ids).toContain("L03");
    expect(report.issues.find((i) => i.ruleId === "L03")?.severity).toBe("warning");
  });

  it("TC09: traffic light button without pull-down triggers warning B02 and zero errors", () => {
    const { ids, report } = ruleIds(getTestCircuit("TC09").document);
    expect(ids).toContain("B02");
    expect(report.counts.error).toBe(0);
    expect(report.issues.find((i) => i.ruleId === "B02")?.severity).toBe("warning");
  });

  it("TC10: button placed on same side of trench triggers error B01 (not duplicated G02)", () => {
    const { ids, report } = ruleIds(getTestCircuit("TC10").document);
    expect(ids).toContain("B01");
    expect(ids).not.toContain("G02");
    expect(report.issues.find((i) => i.ruleId === "B01")?.severity).toBe("error");
  });

  it("TC11: valid common-cathode RGB circuit has zero errors", () => {
    const { report } = ruleIds(getTestCircuit("TC11").document);
    expect(report.counts.error).toBe(0);
    expect(report.counts.warning).toBe(0);
  });

  it("TC12: common-cathode RGB common pin on 5V triggers error R03", () => {
    const { ids, report } = ruleIds(getTestCircuit("TC12").document);
    expect(ids).toContain("R03");
    expect(report.issues.find((i) => i.ruleId === "R03")?.severity).toBe("error");
  });

  it("TC13: servo red on board 5V triggers error S01 and never recommends board 5V", () => {
    const { report } = ruleIds(getTestCircuit("TC13").document);
    const s01 = report.issues.find((i) => i.ruleId === "S01");
    expect(s01?.severity).toBe("error");
    expect(s01?.message).toContain("独立稳压约 5V");
    expect(s01?.suggestion).toContain("独立稳压约 5V");
    expect(s01?.suggestion).not.toContain("改接到板载 5V");
    expect(s01?.suggestion).not.toContain("改接 UNO 5V");
  });

  it("TC14: servo red on GPIO triggers error S03", () => {
    const { ids, report } = ruleIds(getTestCircuit("TC14").document);
    expect(ids).toContain("S03");
    expect(report.issues.find((i) => i.ruleId === "S03")?.severity).toBe("error");
  });

  it("TC15: servo red on VIN triggers error S02", () => {
    const { ids, report } = ruleIds(getTestCircuit("TC15").document);
    expect(ids).toContain("S02");
    expect(report.issues.find((i) => i.ruleId === "S02")?.severity).toBe("error");
  });

  it("TC16: servo on 6xAA battery box triggers error S04", () => {
    const { ids, report } = ruleIds(getTestCircuit("TC16").document);
    expect(ids).toContain("S04");
    expect(report.issues.find((i) => i.ruleId === "S04")?.severity).toBe("error");
  });

  it("TC17: servo on external regulated 5V without common GND triggers S05 and S06", () => {
    const { ids } = ruleIds(getTestCircuit("TC17").document);
    expect(ids).toContain("S05");
    expect(ids).toContain("S06");
  });

  it("TC18: compliant servo wiring has zero errors/warnings, no G08 on multi-wire PSU neg, and passes S12", () => {
    const { ids, report } = ruleIds(getTestCircuit("TC18").document);
    expect(report.counts.error).toBe(0);
    expect(report.counts.warning).toBe(0);
    expect(ids).not.toContain("G08");
    expect(ids).toContain("S12");
    expect(report.issues.find((i) => i.ruleId === "S12")?.severity).toBe("pass");
  });

  it("TC19: servo + potentiometer on UNO 5V/GND has zero errors/warnings (K03)", () => {
    const { ids, report } = ruleIds(getTestCircuit("TC19").document);
    expect(report.counts.error).toBe(0);
    expect(report.counts.warning).toBe(0);
    expect(ids).toContain("S12");
  });

  it("TC20: reversed LM35 (left GND, right 5V) triggers error T01", () => {
    const { ids, report } = ruleIds(getTestCircuit("TC20").document);
    expect(ids).toContain("T01");
    expect(report.issues.find((i) => i.ruleId === "T01")?.severity).toBe("error");
  });

  it("TC21: photodiode divider using 220 ohm instead of 10k triggers warning P02", () => {
    const { ids, report } = ruleIds(getTestCircuit("TC21").document);
    expect(ids).toContain("P02");
    expect(report.issues.find((i) => i.ruleId === "P02")?.severity).toBe("warning");
  });

  it("TC22: floating LED triggers info G01 and zero errors", () => {
    const { ids, report } = ruleIds(getTestCircuit("TC22").document);
    expect(report.counts.error).toBe(0);
    expect(ids).toContain("G01");
  });
});

describe("Confirmed design agreements and extra rules", () => {
  it("accepts 220 ohm resistor on LED cathode (GND) side with zero errors and warnings", () => {
    const doc: CircuitDocument = {
      schemaVersion: 1,
      layoutId: DFR0100_BOARD_ID,
      selectedCourseId: null,
      components: [
        makeLed("led1", "bb:c5:t2", "bb:c6:t2", "red"),
        makeResistor("r1", "bb:c6:t3", "bb:c9:t3", 220),
      ],
      wires: [
        makeWire("w1", boardEp("uno:D13"), boardEp("bb:c5:t1"), "green"),
        makeWire("w2", boardEp("bb:c9:t4"), boardEp("shield:GND_1"), "black"),
      ],
    };
    const { report } = ruleIds(doc);
    expect(report.counts.error).toBe(0);
    expect(report.counts.warning).toBe(0);
  });

  it("flags G08 when two objects share the same breadboard hole", () => {
    const doc: CircuitDocument = {
      schemaVersion: 1,
      layoutId: DFR0100_BOARD_ID,
      selectedCourseId: null,
      components: [
        makeResistor("r1", "bb:c4:t1", "bb:c7:t1", 220),
        makeLed("led1", "bb:c7:t2", "bb:c8:t2", "red"),
      ],
      wires: [
        makeWire("w1", boardEp("uno:D13"), boardEp("bb:c4:t1"), "green"),
        makeWire("w2", boardEp("bb:c8:t4"), boardEp("shield:GND_1"), "black"),
      ],
    };
    const { ids } = ruleIds(doc);
    expect(ids).toContain("G08");
  });

  it("detects redundant wire G03, button short-on-press B03, and external PSU S07", () => {
    const doc: CircuitDocument = {
      schemaVersion: 1,
      layoutId: DFR0100_BOARD_ID,
      selectedCourseId: null,
      components: [
        makeButton("btn1", "bb:c4:t5", "bb:c6:t5", "bb:c4:b1", "bb:c6:b1"),
        makeServo("s1", 860, 140),
        makePowerSupply("psu1", "regulated-5v", 860, 360),
      ],
      wires: [
        makeWire("w-5v", boardEp("shield:5V_1"), boardEp("bb:c4:t1"), "red"),
        makeWire("w-gnd", boardEp("shield:GND_1"), boardEp("bb:c4:b4"), "black"),
        makeWire("w-redun", boardEp("bb:c4:t2"), boardEp("bb:c4:t3"), "red"),
        makeWire("w-s07", termEp("psu1", "pos"), boardEp("shield:5V_2"), "red"),
        makeWire("w-sgnd", termEp("psu1", "neg"), boardEp("shield:GND_2"), "black"),
      ],
    };
    const { ids } = ruleIds(doc);
    expect(ids).toContain("G03");
    expect(ids).toContain("B03");
    expect(ids).toContain("S07");
  });

  it("warns L07 when two LEDs share one resistor", () => {
    const doc: CircuitDocument = {
      schemaVersion: 1,
      layoutId: DFR0100_BOARD_ID,
      selectedCourseId: null,
      components: [
        makeResistor("r-shared", "bb:c8:t3", "bb:c11:t3", 220),
        makeLed("led1", "bb:c5:t2", "bb:c8:t2", "red"),
        makeLed("led2", "bb:c6:t2", "bb:c8:t4", "green"),
      ],
      wires: [
        makeWire("w1", boardEp("uno:D12"), boardEp("bb:c5:t1"), "green"),
        makeWire("w2", boardEp("uno:D13"), boardEp("bb:c6:t1"), "green"),
        makeWire("w3", boardEp("bb:c11:t4"), boardEp("shield:GND_1"), "black"),
      ],
    };
    const { ids } = ruleIds(doc);
    expect(ids).toContain("L07");
  });

  it("warns U01 on USB serial D0/D1 and U02 on non-PWM pin in breathing LED course", () => {
    const breathing = DFR0100_COURSES.find((c) => c.id === "week-6-breathing-led")!;
    const doc: CircuitDocument = {
      schemaVersion: 1,
      layoutId: DFR0100_BOARD_ID,
      selectedCourseId: breathing.id,
      components: [
        makeResistor("r1", "bb:c4:t3", "bb:c7:t3", 220),
        makeLed("led1", "bb:c7:t2", "bb:c8:t2", "green"),
      ],
      wires: [
        makeWire("w1", boardEp("uno:D1"), boardEp("bb:c4:t1"), "green"),
        makeWire("w2", boardEp("bb:c8:t4"), boardEp("shield:GND_1"), "black"),
      ],
    };
    const { ids } = ruleIds(doc, breathing.ruleContext);
    expect(ids).toContain("U01");
    expect(ids).toContain("U02");
    expect(ids).toContain("L06");
  });

  it("passes every built-in Weeks 3-9 course reference circuit with zero errors and zero warnings", () => {
    expect(DFR0100_COURSES).toHaveLength(9);
    for (const course of DFR0100_COURSES) {
      const report = checkCircuit(DFR0100_UNO_SHIELD, course.referenceCircuit, {
        course: course.ruleContext,
        ...getBoardCheckOptions(DFR0100_UNO_SHIELD.id),
      });
      expect(
        { course: course.id, issues: report.issues },
      ).toEqual({
        course: course.id,
        issues: report.issues.filter((i) => i.severity === "pass"),
      });
    }
  });

  it("supports a future 3.3V board (ESP32-S3 style) without modifying the connectivity or rule engine", () => {
    const mockEsp32: BoardProfile = {
      id: boardId("mock-esp32-s3"),
      name: "ESP32-S3 测试板",
      shortName: "ESP32-S3 测试板",
      description: "3.3V 逻辑电平板卡扩展验证",
      logicVoltage: 3.3,
      controllerName: "ESP32-S3",
      shieldName: "测试板",
      powerNames: { logic: "3.3V", gnd: "GND" },
      viewport: { width: 800, height: 600 },
      nodes: [
        {
          id: nodeId("esp:3V3"),
          kind: "board-pin",
          silkscreen: "3V3",
          displayName: "3V3",
          x: 100,
          y: 100,
          maxConnections: 1,
          railGroupId: "bus:3V3",
          capabilities: { power: "logic" },
        },
        {
          id: nodeId("esp:GND"),
          kind: "board-pin",
          silkscreen: "GND",
          displayName: "GND",
          x: 120,
          y: 100,
          maxConnections: 1,
          railGroupId: "bus:GND",
          capabilities: { power: "gnd" },
        },
        {
          id: nodeId("esp:GPIO4"),
          kind: "board-pin",
          silkscreen: "GPIO4",
          displayName: "GPIO4",
          x: 140,
          y: 100,
          maxConnections: 1,
          railGroupId: "pin:GPIO4",
          capabilities: { signals: ["pwm", "gpio"], pinNumber: "4" },
        },
      ],
      visual: {
        primitives: [],
        headerBanks: [],
        workbenchZone: { rect: { x: 500, y: 50, width: 250, height: 400 }, label: "工作台", hint: "" },
        silkscreenLabels: [],
      },
    };

    const shortDoc: CircuitDocument = {
      schemaVersion: 1,
      layoutId: mockEsp32.id,
      components: [],
      wires: [makeWire("w-short", boardEp("esp:3V3"), boardEp("esp:GND"), "red")],
    };

    const graph = analyzeConnectivity(mockEsp32, shortDoc);
    expect(graph.netByNode.get(nodeId("esp:3V3"))).toBe(graph.netByNode.get(nodeId("esp:GND")));

    const report = checkCircuit(mockEsp32, shortDoc);
    const g04 = report.issues.find((i: { ruleId: string }) => i.ruleId === "G04");
    expect(g04?.severity).toBe("error");
    expect(g04?.message).toContain("3V3");
    expect(g04?.message).toContain("GND");
  });
});
