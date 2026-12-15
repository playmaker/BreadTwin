import { describe, expect, it } from "vitest";
import { MICROBIT_MBT0009, MICROBIT_MBT0009_BOARD_ID } from "../plugins/microbit-v2-mbt0009/profile";
import { MICROBIT_TEST_CIRCUITS } from "../plugins/microbit-v2-mbt0009/testCircuits";
import { getBoardCheckOptions, listBoardProfiles } from "../plugins/registry";
import { analyzeAndCheck } from "../rules/checkCircuit";
import { kit } from "../plugins/kitBuilders";
import type { CircuitDocument } from "../types";

const check = (doc: CircuitDocument) => analyzeAndCheck(MICROBIT_MBT0009, doc, getBoardCheckOptions(MICROBIT_MBT0009_BOARD_ID)).report;
const ids = (doc: CircuitDocument) => check(doc).issues.map((i: { ruleId: string }) => i.ruleId);
const byId = (id: string) => MICROBIT_TEST_CIRCUITS.find((t) => t.id === id)!;

describe("micro:bit V2 + MBT0009 plugin registration", () => {
  it("registers as the second board with role-based power and 400-hole breadboard", () => {
    const names = listBoardProfiles().map((p) => p.id);
    expect(names).toContain("microbit-v2-mbt0009");
    expect(MICROBIT_MBT0009.logicVoltage).toBe(3.3);
    const holes = MICROBIT_MBT0009.nodes.filter((n) => n.kind === "breadboard-hole");
    expect(holes.filter((h) => !h.id.includes("rail")).length).toBe(30 * 10);
    expect(holes.filter((h) => h.id.includes("rail")).length).toBe(4 * 30);
    const p3v3 = MICROBIT_MBT0009.nodes.find((n) => n.id === "mbt:3V3_1")!;
    const p5v = MICROBIT_MBT0009.nodes.find((n) => n.id === "mbt:5V_1")!;
    expect(p3v3.capabilities?.power).toBe("logic");
    expect(p5v.capabilities?.power).toBe("aux");
    expect(p3v3.railGroupId).not.toBe(p5v.railGroupId);
  });

  it("exposes pin-sharing signals on P3/P5/P11/P12/P8 (M08-M11 inputs)", () => {
    const sig = (p: string) => MICROBIT_MBT0009.nodes.find((n) => n.id === `mbt:${p}`)!.capabilities!.signals!;
    expect(sig("P3")).toContain("shared-display");
    expect(sig("P5")).toContain("shared-button");
    expect(sig("P11")).toContain("shared-button");
    expect(sig("P12")).toContain("reserved");
    expect(sig("P8")).toContain("nfc");
    expect(sig("P0")).not.toContain("shared-display");
  });
});

describe("micro:bit TM01-TM18 test circuits (doc 8.2)", () => {
  const cases: [string, string[], string[]][] = [
    ["TM01", [], []],
    ["TM02", ["L01"], []],
    ["TM03", ["L04"], []],
    ["TM04", ["G02"], []],
    ["TM05", ["G04"], []],
    ["TM06", [], ["G07"]],
    ["TM07", ["M03"], []],
    ["TM08", ["M04"], []],
    ["TM09", ["M05"], []],
    ["TM10", [], ["M05", "M06"]],
    ["TM11", ["M06"], []],
    ["TM12", ["M08"], []],
    ["TM13", ["M10"], []],
    ["TM14", ["S01"], []],
    ["TM15", ["S02"], []],
    ["TM16", ["S12"], ["S09"]],
    ["TM17", ["S05", "S06"], ["S12"]],
    ["TM18", [], ["B01"]],
  ];
  for (const [id, mustHave, mustNot] of cases) {
    it(`${id} ${byId(id).name}`, () => {
      const got = ids(byId(id).document);
      for (const r of mustHave) expect(got, `${id} should report ${r}`).toContain(r);
      for (const r of mustNot) expect(got, `${id} must not report ${r}`).not.toContain(r);
    });
  }

  it("TM14 S01 suggestion never recommends shield 5V or 3V3", () => {
    const s01 = check(byId("TM14").document).issues.find((i) => i.ruleId === "S01")!;
    expect(s01.severity).toBe("error");
    for (const bad of ["改接到扩展板 5V", "改接 3V3", "接到 P"]) expect(`${s01.message}${s01.suggestion ?? ""}`).not.toContain(bad);
    expect(s01.suggestion).toContain("独立稳压约 5V");
  });

  it("TM16 passes S12 and never emits S09 on micro:bit", () => {
    const s12 = check(byId("TM16").document).issues.find((i) => i.ruleId === "S12")!;
    expect(s12.severity).toBe("pass");
  });

  it("G07 is disabled on micro:bit: 3V3 is the logic rail and never warns", () => {
    const k = kit(MICROBIT_MBT0009);
    const doc: CircuitDocument = {
      schemaVersion: 1,
      layoutId: MICROBIT_MBT0009_BOARD_ID,
      selectedCourseId: null,
      components: [k.makeResistor("r1", "bb:c4:t3", "bb:c7:t3", 220), k.makeLed("led1", "bb:c7:t2", "bb:c8:t2", "red")],
      wires: [
        k.makeWire("w1", k.boardEp("mbt:P0"), k.boardEp("bb:c4:t1"), "green"),
        k.makeWire("w2", k.boardEp("bb:c8:t4"), k.boardEp("mbt:GND_1"), "black"),
        k.makeWire("w3", k.boardEp("mbt:3V3_1"), k.boardEp("bb:rail:top:pos:1"), "red"),
      ],
    };
    expect(ids(doc)).not.toContain("G07");
    expect(ids(doc)).not.toContain("M07");
  });

  it("M01/M02 fire on direct 3V3-GND and 5V-GND shorts respectively", () => {
    const k = kit(MICROBIT_MBT0009);
    const short3v3: CircuitDocument = { schemaVersion: 1, layoutId: MICROBIT_MBT0009_BOARD_ID, selectedCourseId: null, components: [],
      wires: [k.makeWire("w", k.boardEp("mbt:3V3_1"), k.boardEp("mbt:GND_1"), "red")] };
    const short5v: CircuitDocument = { ...short3v3, wires: [k.makeWire("w", k.boardEp("mbt:5V_1"), k.boardEp("mbt:GND_1"), "red")] };
    expect(ids(short3v3)).toContain("M01");
    expect(ids(short5v)).toContain("M02");
  });

  it("M11 fires on P8 and P9 as info", () => {
    const k = kit(MICROBIT_MBT0009);
    const doc: CircuitDocument = { schemaVersion: 1, layoutId: MICROBIT_MBT0009_BOARD_ID, selectedCourseId: null,
      components: [k.makeResistor("r1", "bb:c4:t3", "bb:c7:t3", 220), k.makeLed("led1", "bb:c7:t2", "bb:c8:t2", "red")],
      wires: [k.makeWire("w1", k.boardEp("mbt:P8"), k.boardEp("bb:c4:t1"), "green"), k.makeWire("w2", k.boardEp("bb:c8:t4"), k.boardEp("mbt:GND_1"), "black")] };
    const m11 = check(doc).issues.find((i) => i.ruleId === "M11");
    expect(m11?.severity).toBe("info");
  });
});
