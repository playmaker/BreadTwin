import { DFR0100_BOARD_ID } from "./profile";
import type { CircuitDocument } from "../../types";
import {
  boardEp,
  DFR0100_COURSES,
  makeButton,
  makeBuzzer,
  makeLed,
  makeLm35,
  makePhotodiode,
  makePotentiometer,
  makePowerSupply,
  makeResistor,
  makeRgbLed,
  makeServo,
  makeWire,
  termEp,
} from "./courses";

export interface NamedTestCircuit {
  id: string;
  name: string;
  description: string;
  document: CircuitDocument;
  expected: readonly { ruleId: string; severity: "error" | "warning" | "info" | "pass" }[];
}

function baseDoc(
  components: CircuitDocument["components"],
  wires: CircuitDocument["wires"],
): CircuitDocument {
  return {
    schemaVersion: 1,
    layoutId: DFR0100_BOARD_ID,
    selectedCourseId: null,
    components,
    wires,
  };
}

const week5Ref = DFR0100_COURSES.find((c) => c.id === "week-5-traffic-light")!
  .referenceCircuit;

export const UNO_TEST_CIRCUITS: readonly NamedTestCircuit[] = [
  {
    id: "TC01",
    expected: [],
    name: "正确的 LED 电路",
    description: "数字 13 -> 220Ω -> LED 长脚；LED 短脚 -> GND",
    document: baseDoc(
      [
        makeResistor("r1", "bb:c4:t3", "bb:c7:t3", 220, "220Ω"),
        makeLed("led1", "bb:c7:t2", "bb:c8:t2", "red", "LED"),
      ],
      [
        makeWire("w1", boardEp("uno:D13"), boardEp("bb:c4:t1"), "green"),
        makeWire("w2", boardEp("bb:c8:t4"), boardEp("shield:GND_1"), "black"),
      ],
    ),
  },
  {
    id: "TC02",
    expected: [{ ruleId: "L01", severity: "error" }],
    name: "LED 缺电阻",
    description: "数字 13 直接连 LED 长脚，短脚连 GND",
    document: baseDoc(
      [makeLed("led1", "bb:c7:t2", "bb:c8:t2", "red", "LED")],
      [
        makeWire("w1", boardEp("uno:D13"), boardEp("bb:c7:t1"), "green"),
        makeWire("w2", boardEp("bb:c8:t4"), boardEp("shield:GND_1"), "black"),
      ],
    ),
  },
  {
    id: "TC03",
    expected: [{ ruleId: "L04", severity: "error" }],
    name: "LED 接反",
    description: "数字 13 -> 220Ω -> LED 短脚；LED 长脚 -> GND",
    document: baseDoc(
      [
        makeResistor("r1", "bb:c4:t3", "bb:c7:t3", 220, "220Ω"),
        makeLed("led1", "bb:c8:t2", "bb:c7:t2", "red", "接反 LED"),
      ],
      [
        makeWire("w1", boardEp("uno:D13"), boardEp("bb:c4:t1"), "green"),
        makeWire("w2", boardEp("bb:c8:t4"), boardEp("shield:GND_1"), "black"),
      ],
    ),
  },
  {
    id: "TC04",
    expected: [{ ruleId: "G02", severity: "error" }],
    name: "同一排误插",
    description: "电阻两脚插在同一列、凹槽同侧的两个孔里",
    document: baseDoc(
      [
        makeResistor("r1", "bb:c7:t3", "bb:c7:t5", 220, "短接电阻"),
        makeLed("led1", "bb:c7:t2", "bb:c8:t2", "red", "LED"),
      ],
      [
        makeWire("w1", boardEp("uno:D13"), boardEp("bb:c7:t1"), "green"),
        makeWire("w2", boardEp("bb:c8:t4"), boardEp("shield:GND_1"), "black"),
      ],
    ),
  },
  {
    id: "TC05",
    expected: [{ ruleId: "G06", severity: "error" }],
    name: "缺地",
    description: "删掉 LED 短脚到 GND 的导线",
    document: baseDoc(
      [
        makeResistor("r1", "bb:c4:t3", "bb:c7:t3", 220, "220Ω"),
        makeLed("led1", "bb:c7:t2", "bb:c8:t2", "red", "LED"),
      ],
      [makeWire("w1", boardEp("uno:D13"), boardEp("bb:c4:t1"), "green")],
    ),
  },
  {
    id: "TC06",
    expected: [{ ruleId: "G04", severity: "error" }],
    name: "电源短路",
    description: "扩展板 5V 与 GND 接到同一半排造成短路",
    document: baseDoc(
      [],
      [
        makeWire("w1", boardEp("shield:5V_1"), boardEp("bb:c5:t1"), "red"),
        makeWire("w2", boardEp("bb:c5:t3"), boardEp("shield:GND_1"), "black"),
      ],
    ),
  },
  {
    id: "TC07",
    expected: [{ ruleId: "L02", severity: "error" }],
    name: "LED 电阻过小",
    description: "串联 47Ω 电阻（小于 100Ω）",
    document: baseDoc(
      [
        makeResistor("r1", "bb:c4:t3", "bb:c7:t3", 47, "47Ω"),
        makeLed("led1", "bb:c7:t2", "bb:c8:t2", "red", "LED"),
      ],
      [
        makeWire("w1", boardEp("uno:D13"), boardEp("bb:c4:t1"), "green"),
        makeWire("w2", boardEp("bb:c8:t4"), boardEp("shield:GND_1"), "black"),
      ],
    ),
  },
  {
    id: "TC08",
    expected: [{ ruleId: "L03", severity: "warning" }],
    name: "LED 电阻偏大",
    description: "串联 10kΩ 电阻（大于课程 220Ω）",
    document: baseDoc(
      [
        makeResistor("r1", "bb:c4:t3", "bb:c7:t3", 10000, "10kΩ"),
        makeLed("led1", "bb:c7:t2", "bb:c8:t2", "red", "LED"),
      ],
      [
        makeWire("w1", boardEp("uno:D13"), boardEp("bb:c4:t1"), "green"),
        makeWire("w2", boardEp("bb:c8:t4"), boardEp("shield:GND_1"), "black"),
      ],
    ),
  },
  {
    id: "TC09",
    expected: [{ ruleId: "B02", severity: "warning" }],
    name: "交通灯按钮缺下拉",
    description: "第 5 周 5 个 LED 和按钮，但去掉按钮的 220Ω 下拉电阻",
    document: {
      ...week5Ref,
      selectedCourseId: null,
      components: week5Ref.components.filter((c: { id: string }) => c.id !== "r-btn"),
      wires: week5Ref.wires.filter((w: { id: string }) => w.id !== "w-bgnd"),
    },
  },
  {
    id: "TC10",
    expected: [{ ruleId: "B01", severity: "error" }],
    name: "按钮方向错",
    description: "四脚按钮顺着凹槽方向插在同一侧半排里",
    document: baseDoc(
      [
        makeButton("btn1", "bb:c6:t1", "bb:c8:t1", "bb:c6:t3", "bb:c8:t3", "方向错按钮"),
      ],
      [
        makeWire("w1", boardEp("shield:5V_1"), boardEp("bb:c6:t4"), "red"),
        makeWire("w2", boardEp("uno:D9"), boardEp("bb:c8:t4"), "green"),
        makeWire("w3", boardEp("shield:GND_1"), boardEp("bb:c10:t4"), "black"),
      ],
    ),
  },
  {
    id: "TC11",
    expected: [],
    name: "RGB 正确",
    description: "共阴 RGB 公共脚接 GND，R/G/B 各自串 220Ω 接 9/10/11",
    document: baseDoc(
      [
        makeRgbLed("rgb1", "bb:c7:b1", "bb:c8:b1", "bb:c9:b1", "bb:c10:b1", ["R", "GND", "G", "B"]),
        makeResistor("r-r", "bb:c7:t4", "bb:c7:b2", 220),
        makeResistor("r-g", "bb:c9:t4", "bb:c9:b2", 220),
        makeResistor("r-b", "bb:c10:t4", "bb:c10:b2", 220),
      ],
      [
        makeWire("w-r", boardEp("uno:D9"), boardEp("bb:c7:t1"), "green"),
        makeWire("w-g", boardEp("uno:D10"), boardEp("bb:c9:t1"), "green"),
        makeWire("w-b", boardEp("uno:D11"), boardEp("bb:c10:t1"), "green"),
        makeWire("w-gnd", boardEp("bb:c8:b4"), boardEp("shield:GND_1"), "black"),
      ],
    ),
  },
  {
    id: "TC12",
    expected: [{ ruleId: "R03", severity: "error" }],
    name: "RGB 公共脚接 5V",
    description: "共阴 RGB 公共脚误接扩展板 5V",
    document: baseDoc(
      [
        makeRgbLed("rgb1", "bb:c7:b1", "bb:c8:b1", "bb:c9:b1", "bb:c10:b1", ["R", "GND", "G", "B"]),
        makeResistor("r-r", "bb:c7:t4", "bb:c7:b2", 220),
        makeResistor("r-g", "bb:c9:t4", "bb:c9:b2", 220),
        makeResistor("r-b", "bb:c10:t4", "bb:c10:b2", 220),
      ],
      [
        makeWire("w-r", boardEp("uno:D9"), boardEp("bb:c7:t1"), "green"),
        makeWire("w-g", boardEp("uno:D10"), boardEp("bb:c9:t1"), "green"),
        makeWire("w-b", boardEp("uno:D11"), boardEp("bb:c10:t1"), "green"),
        makeWire("w-5v", boardEp("bb:c8:b4"), boardEp("shield:5V_1"), "red"),
        makeWire("w-gnd-keep", boardEp("bb:c15:b4"), boardEp("shield:GND_1"), "black"),
      ],
    ),
  },
  {
    id: "TC13",
    expected: [{ ruleId: "S01", severity: "error" }],
    name: "舵机接板载 5V",
    description: "舵机红线误接扩展板 5V（违反第 9 周课程规则）",
    document: baseDoc(
      [makeServo("servo1", 860, 140, "9G 舵机")],
      [
        makeWire("w-vcc", termEp("servo1", "vcc"), boardEp("shield:5V_1"), "red"),
        makeWire("w-gnd", termEp("servo1", "gnd"), boardEp("shield:GND_1"), "brown"),
        makeWire("w-sig", termEp("servo1", "signal"), boardEp("uno:D9"), "orange"),
      ],
    ),
  },
  {
    id: "TC14",
    expected: [{ ruleId: "S03", severity: "error" }],
    name: "舵机接 GPIO",
    description: "舵机红线误接数字脚 8",
    document: baseDoc(
      [makeServo("servo1", 860, 140, "9G 舵机")],
      [
        makeWire("w-vcc", termEp("servo1", "vcc"), boardEp("uno:D8"), "red"),
        makeWire("w-gnd", termEp("servo1", "gnd"), boardEp("shield:GND_1"), "brown"),
        makeWire("w-sig", termEp("servo1", "signal"), boardEp("uno:D9"), "orange"),
      ],
    ),
  },
  {
    id: "TC15",
    expected: [{ ruleId: "S02", severity: "error" }],
    name: "舵机接 VIN",
    description: "舵机红线误接 VIN",
    document: baseDoc(
      [makeServo("servo1", 860, 140, "9G 舵机")],
      [
        makeWire("w-vcc", termEp("servo1", "vcc"), boardEp("uno:VIN"), "red"),
        makeWire("w-gnd", termEp("servo1", "gnd"), boardEp("shield:GND_1"), "brown"),
        makeWire("w-sig", termEp("servo1", "signal"), boardEp("uno:D9"), "orange"),
      ],
    ),
  },
  {
    id: "TC16",
    expected: [{ ruleId: "S04", severity: "error" }],
    name: "舵机用 6xAA 电池盒",
    description: "舵机红线接外接电源类型 6xAA 电池盒（非稳压 5V）",
    document: baseDoc(
      [
        makeServo("servo1", 860, 140, "9G 舵机"),
        makePowerSupply("psu1", "battery-6xaa", 860, 360, "6xAA 电池盒"),
      ],
      [
        makeWire("w-vcc", termEp("servo1", "vcc"), termEp("psu1", "pos"), "red"),
        makeWire("w-gnd", termEp("servo1", "gnd"), termEp("psu1", "neg"), "brown"),
        makeWire("w-cgnd", termEp("psu1", "neg"), boardEp("shield:GND_1"), "black"),
        makeWire("w-sig", termEp("servo1", "signal"), boardEp("uno:D9"), "orange"),
      ],
    ),
  },
  {
    id: "TC17",
    expected: [{ ruleId: "S05", severity: "error" }, { ruleId: "S06", severity: "error" }],
    name: "舵机外接稳压 5V 但未共地",
    description: "外接稳压 5V 负极未连接到 UNO GND",
    document: baseDoc(
      [
        makeServo("servo1", 860, 140, "9G 舵机"),
        makePowerSupply("psu1", "regulated-5v", 860, 360, "独立稳压 5V"),
      ],
      [
        makeWire("w-vcc", termEp("servo1", "vcc"), termEp("psu1", "pos"), "red"),
        makeWire("w-gnd", termEp("servo1", "gnd"), termEp("psu1", "neg"), "brown"),
        makeWire("w-sig", termEp("servo1", "signal"), boardEp("uno:D9"), "orange"),
      ],
    ),
  },
  {
    id: "TC18",
    expected: [{ ruleId: "S12", severity: "pass" }],
    name: "舵机正确接法",
    description: "独立稳压约 5V 供电并与 UNO 共地，信号接脚 9",
    document: baseDoc(
      [
        makeServo("servo1", 860, 140, "9G 舵机"),
        makePowerSupply("psu1", "regulated-5v", 860, 360, "独立稳压 5V"),
      ],
      [
        makeWire("w-vcc", termEp("servo1", "vcc"), termEp("psu1", "pos"), "red"),
        makeWire("w-gnd", termEp("servo1", "gnd"), termEp("psu1", "neg"), "brown"),
        makeWire("w-cgnd", termEp("psu1", "neg"), boardEp("shield:GND_1"), "black"),
        makeWire("w-sig", termEp("servo1", "signal"), boardEp("uno:D9"), "orange"),
      ],
    ),
  },
  {
    id: "TC19",
    expected: [{ ruleId: "S12", severity: "pass" }],
    name: "可控舵机",
    description: "TC18 + 10kΩ 电位器两端接 UNO 5V/GND，中间脚接 A0",
    document: baseDoc(
      [
        makeServo("servo1", 860, 140, "9G 舵机"),
        makePowerSupply("psu1", "regulated-5v", 860, 360, "独立稳压 5V"),
        makePotentiometer("pot1", "bb:c8:b2", "bb:c9:b2", "bb:c10:b2", 10000, "10kΩ 电位器"),
      ],
      [
        makeWire("w-vcc", termEp("servo1", "vcc"), termEp("psu1", "pos"), "red"),
        makeWire("w-gnd", termEp("servo1", "gnd"), termEp("psu1", "neg"), "brown"),
        makeWire("w-cgnd", termEp("psu1", "neg"), boardEp("shield:GND_1"), "black"),
        makeWire("w-sig", termEp("servo1", "signal"), boardEp("uno:D9"), "orange"),
        makeWire("w-p5v", boardEp("shield:5V_1"), boardEp("bb:c8:b1"), "red"),
        makeWire("w-pa0", boardEp("uno:A0"), boardEp("bb:c9:b5"), "blue"),
        makeWire("w-pgnd", boardEp("bb:c10:b5"), boardEp("shield:GND_2"), "black"),
      ],
    ),
  },
  {
    id: "TC20",
    expected: [{ ruleId: "T01", severity: "error" }],
    name: "LM35 接反",
    description: "字样面朝自己时左脚接 GND、右脚接 5V，中间脚接 A0",
    document: baseDoc(
      [
        makeLm35("lm1", "bb:c11:b2", "bb:c12:b2", "bb:c13:b2", "front", "LM35"),
        makeBuzzer("buz1", "bb:c5:t3", "bb:c7:t3", "蜂鸣器"),
      ],
      [
        makeWire("w-lgnd", boardEp("shield:GND_1"), boardEp("bb:c11:b1"), "black"),
        makeWire("w-a0", boardEp("uno:A0"), boardEp("bb:c12:b5"), "blue"),
        makeWire("w-r5v", boardEp("shield:5V_1"), boardEp("bb:c13:b5"), "red"),
        makeWire("w-d8", boardEp("uno:D8"), boardEp("bb:c5:t1"), "green"),
        makeWire("w-bgnd", boardEp("bb:c7:t4"), boardEp("shield:GND_2"), "black"),
      ],
    ),
  },
  {
    id: "TC21",
    expected: [{ ruleId: "P02", severity: "warning" }],
    name: "感光灯电阻拿错",
    description: "光敏分压误用 220Ω 电阻代替 10kΩ",
    document: baseDoc(
      [
        makeResistor("r-photo", "bb:c10:b2", "bb:c13:b2", 220, "误用 220Ω"),
        makePhotodiode("pd1", "bb:c10:b3", "bb:c8:b3", "光敏二极管"),
        makeResistor("r-led", "bb:c3:t3", "bb:c6:t3", 220, "LED 电阻"),
        makeLed("led1", "bb:c6:t2", "bb:c7:t2", "yellow", "LED"),
      ],
      [
        makeWire("w-5v", boardEp("shield:5V_1"), boardEp("bb:c13:b1"), "red"),
        makeWire("w-a0", boardEp("uno:A0"), boardEp("bb:c10:b5"), "blue"),
        makeWire("w-pgnd", boardEp("bb:c8:b5"), boardEp("shield:GND_1"), "black"),
        makeWire("w-d13", boardEp("uno:D13"), boardEp("bb:c3:t1"), "green"),
        makeWire("w-lgnd", boardEp("bb:c7:t4"), boardEp("shield:GND_2"), "black"),
      ],
    ),
  },
  {
    id: "TC22",
    expected: [{ ruleId: "G01", severity: "info" }],
    name: "未连接点",
    description: "放置一只 LED，两脚都不插孔",
    document: baseDoc([makeLed("led1", null, null, "red", "未插 LED")], []),
  },
];

export function getTestCircuit(id: string): NamedTestCircuit {
  const found = UNO_TEST_CIRCUITS.find((t) => t.id === id);
  if (!found) {
    throw new Error(`Unknown test circuit ${id}`);
  }
  return found;
}
