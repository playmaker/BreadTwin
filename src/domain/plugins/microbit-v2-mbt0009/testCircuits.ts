import type { CircuitDocument, NodeId } from "../../types";
import { kit } from "../kitBuilders";
import { MICROBIT_MBT0009, MICROBIT_MBT0009_BOARD_ID } from "./profile";
import type { NamedTestCircuit } from "../types";

const { boardEp, termEp, makeWire, makeServo, makePowerSupply, makeLed, makeResistor, makeButton, makePotentiometer } = kit(MICROBIT_MBT0009);

function doc(components: CircuitDocument["components"], wires: CircuitDocument["wires"]): CircuitDocument {
  return { schemaVersion: 1, layoutId: MICROBIT_MBT0009_BOARD_ID, selectedCourseId: null, components, wires };
}

// micro:bit breadboard: col c -> x = 640 + (c-1)*20 ; top rows f..j y=230..310 ; bottom rows e..a y=366..446
// holes are addressed by id "bb:c<col>:t<row>" (row 1=f..5=j) / "bb:c<col>:b<row>" (row 1=e..5=a)
const E = (ruleId: string, severity: "error" | "warning" | "info" | "pass") => ({ ruleId, severity });

export const MICROBIT_TEST_CIRCUITS: readonly NamedTestCircuit[] = [
  { id: "TM01", name: "正确的 LED 电路", description: "扩展板 P0 → 220Ω → LED 长脚；短脚 → 扩展板 GND", expected: [],
    document: doc([makeResistor("r1", "bb:c4:t3", "bb:c7:t3", 220), makeLed("led1", "bb:c7:t2", "bb:c8:t2", "red")],
      [makeWire("w1", boardEp("mbt:P0"), boardEp("bb:c4:t1"), "green"), makeWire("w2", boardEp("bb:c8:t4"), boardEp("mbt:GND_1"), "black")]) },
  { id: "TM02", name: "LED 缺电阻", description: "P0 → LED 长脚；短脚 → GND", expected: [E("L01", "error")],
    document: doc([makeLed("led1", "bb:c7:t2", "bb:c8:t2", "red")],
      [makeWire("w1", boardEp("mbt:P0"), boardEp("bb:c7:t1"), "green"), makeWire("w2", boardEp("bb:c8:t4"), boardEp("mbt:GND_1"), "black")]) },
  { id: "TM03", name: "LED 接反", description: "P0 → 220Ω → LED 短脚；长脚 → GND", expected: [E("L04", "error")],
    document: doc([makeResistor("r1", "bb:c4:t3", "bb:c7:t3", 220), makeLed("led1", "bb:c8:t2", "bb:c7:t2", "red")],
      [makeWire("w1", boardEp("mbt:P0"), boardEp("bb:c4:t1"), "green"), makeWire("w2", boardEp("bb:c8:t4"), boardEp("mbt:GND_1"), "black")]) },
  { id: "TM04", name: "同一半排误插", description: "电阻两脚插在同一列同侧", expected: [E("G02", "error")],
    document: doc([makeResistor("r1", "bb:c7:t3", "bb:c7:t5", 220), makeLed("led1", "bb:c7:t2", "bb:c8:t2", "red")],
      [makeWire("w1", boardEp("mbt:P0"), boardEp("bb:c7:t1"), "green"), makeWire("w2", boardEp("bb:c8:t4"), boardEp("mbt:GND_1"), "black")]) },
  { id: "TM05", name: "3V3 短路", description: "3V3 → 半排；同半排 → GND", expected: [E("G04", "error")],
    document: doc([], [makeWire("w1", boardEp("mbt:3V3_1"), boardEp("bb:c5:t1"), "red"), makeWire("w2", boardEp("bb:c5:t3"), boardEp("mbt:GND_1"), "black")]) },
  { id: "TM06", name: "3V3 正常使用不提醒", description: "TM01 + 3V3 接到电源轨 +", expected: [],
    document: doc([makeResistor("r1", "bb:c4:t3", "bb:c7:t3", 220), makeLed("led1", "bb:c7:t2", "bb:c8:t2", "red")],
      [makeWire("w1", boardEp("mbt:P0"), boardEp("bb:c4:t1"), "green"), makeWire("w2", boardEp("bb:c8:t4"), boardEp("mbt:GND_1"), "black"), makeWire("w3", boardEp("mbt:3V3_1"), boardEp("bb:rail:top:pos:1"), "red")]) },
  { id: "TM07", name: "5V 接到 3V3", description: "扩展板 5V → 导线 → 扩展板 3V3", expected: [E("M03", "error")],
    document: doc([], [makeWire("w1", boardEp("mbt:5V_1"), boardEp("mbt:3V3_1"), "red")]) },
  { id: "TM08", name: "外接 5V 接到 P 脚", description: "外接 5V + → P1；外接 − → GND", expected: [E("M04", "error")],
    document: doc([makePowerSupply("psu1", "regulated-5v", 880, 100)],
      [makeWire("w1", termEp("psu1", "pos"), boardEp("mbt:P1"), "red"), makeWire("w2", termEp("psu1", "neg"), boardEp("mbt:GND_1"), "black")]) },
  { id: "TM09", name: "电位器 5V 供电输出接 P 脚", description: "电位器两端 5V/GND，中间脚 → P0", expected: [E("M05", "error")],
    document: doc([makePotentiometer("pot1", "bb:c8:b2", "bb:c9:b2", "bb:c10:b2", 10000)],
      [makeWire("w1", boardEp("mbt:5V_1"), boardEp("bb:c8:b1"), "red"), makeWire("w2", boardEp("mbt:GND_1"), boardEp("bb:c10:b1"), "black"), makeWire("w3", boardEp("mbt:P0"), boardEp("bb:c9:b5"), "blue")]) },
  { id: "TM10", name: "电位器 3V3 供电", description: "电位器两端 3V3/GND，中间脚 → P0", expected: [],
    document: doc([makePotentiometer("pot1", "bb:c8:b2", "bb:c9:b2", "bb:c10:b2", 10000)],
      [makeWire("w1", boardEp("mbt:3V3_1"), boardEp("bb:c8:b1"), "red"), makeWire("w2", boardEp("mbt:GND_1"), boardEp("bb:c10:b1"), "black"), makeWire("w3", boardEp("mbt:P0"), boardEp("bb:c9:b5"), "blue")]) },
  { id: "TM11", name: "LED 用扩展板 5V 供电", description: "5V → 220Ω → LED 长脚；短脚 → GND", expected: [E("M06", "warning"), E("L05", "warning")],
    document: doc([makeResistor("r1", "bb:c4:t3", "bb:c7:t3", 220), makeLed("led1", "bb:c7:t2", "bb:c8:t2", "red")],
      [makeWire("w1", boardEp("mbt:5V_1"), boardEp("bb:c4:t1"), "red"), makeWire("w2", boardEp("bb:c8:t4"), boardEp("mbt:GND_1"), "black")]) },
  { id: "TM12", name: "使用与点阵共用的脚", description: "TM01 中 P0 改为 P3", expected: [E("M08", "info")],
    document: doc([makeResistor("r1", "bb:c4:t3", "bb:c7:t3", 220), makeLed("led1", "bb:c7:t2", "bb:c8:t2", "red")],
      [makeWire("w1", boardEp("mbt:P3"), boardEp("bb:c4:t1"), "green"), makeWire("w2", boardEp("bb:c8:t4"), boardEp("mbt:GND_1"), "black")]) },
  { id: "TM13", name: "使用 P12", description: "TM01 中 P0 改为 P12", expected: [E("M10", "warning")],
    document: doc([makeResistor("r1", "bb:c4:t3", "bb:c7:t3", 220), makeLed("led1", "bb:c7:t2", "bb:c8:t2", "red")],
      [makeWire("w1", boardEp("mbt:P12"), boardEp("bb:c4:t1"), "green"), makeWire("w2", boardEp("bb:c8:t4"), boardEp("mbt:GND_1"), "black")]) },
  { id: "TM14", name: "舵机接扩展板 5V", description: "信号 → P0；红 → 5V；棕 → GND", expected: [E("S01", "error")],
    document: doc([makeServo("servo1", 880, 120)],
      [makeWire("w1", termEp("servo1", "vcc"), boardEp("mbt:5V_1"), "red"), makeWire("w2", termEp("servo1", "gnd"), boardEp("mbt:GND_1"), "brown"), makeWire("w3", termEp("servo1", "signal"), boardEp("mbt:P0"), "orange")]) },
  { id: "TM15", name: "舵机接 3V3", description: "信号 → P0；红 → 3V3；棕 → GND", expected: [E("S02", "error")],
    document: doc([makeServo("servo1", 880, 120)],
      [makeWire("w1", termEp("servo1", "vcc"), boardEp("mbt:3V3_1"), "red"), makeWire("w2", termEp("servo1", "gnd"), boardEp("mbt:GND_1"), "brown"), makeWire("w3", termEp("servo1", "signal"), boardEp("mbt:P0"), "orange")]) },
  { id: "TM16", name: "舵机正确接法", description: "红 → 外接 5V+；棕 → 外接 −；外接 − → GND；信号 → P0", expected: [E("S12", "pass")],
    document: doc([makeServo("servo1", 880, 120), makePowerSupply("psu1", "regulated-5v", 880, 330)],
      [makeWire("w1", termEp("servo1", "vcc"), termEp("psu1", "pos"), "red"), makeWire("w2", termEp("servo1", "gnd"), termEp("psu1", "neg"), "brown"), makeWire("w3", termEp("psu1", "neg"), boardEp("mbt:GND_1"), "black"), makeWire("w4", termEp("servo1", "signal"), boardEp("mbt:P0"), "orange")]) },
  { id: "TM17", name: "舵机外接稳压 5V 但未共地", description: "同 TM16，外接 − 未接 GND", expected: [E("S05", "error"), E("S06", "error")],
    document: doc([makeServo("servo1", 880, 120), makePowerSupply("psu1", "regulated-5v", 880, 330)],
      [makeWire("w1", termEp("servo1", "vcc"), termEp("psu1", "pos"), "red"), makeWire("w2", termEp("servo1", "gnd"), termEp("psu1", "neg"), "brown"), makeWire("w3", termEp("servo1", "signal"), boardEp("mbt:P0"), "orange")]) },
  { id: "TM18", name: "按钮跨凹槽", description: "四脚按钮跨凹槽，一侧 3V3，另一侧 P1", expected: [E("B02", "warning")],
    document: doc([makeButton("btn1", "bb:c13:t5", "bb:c15:t5", "bb:c13:b1", "bb:c15:b1")],
      [makeWire("w1", boardEp("mbt:3V3_1"), boardEp("bb:c13:t1"), "red"), makeWire("w2", boardEp("mbt:P1"), boardEp("bb:c13:b4"), "green")]) },
];

export const MICROBIT_LAYOUT_TESTS = {
  TM19: { name: "打开旧工程", description: "无 layoutId 的旧文件按 UNO 布局打开", expected: ["uno-shield"] },
  TM20: { name: "切换布局", description: "有电路的 UNO 工程切换到 micro:bit 需确认并清空", expected: ["confirm", "clear"] },
} as const;

export type { NodeId };
