import type { BoardRule } from "../types";
import type { BoardRuleCatalogEntry } from "../types";
import type { RgbLedComponent } from "../../types";
import { getNetForPin, getNetForTerminal, traceThroughResistors } from "../../connectivity/analyze";

export const UNO_RULE_CATALOG: Readonly<Record<string, BoardRuleCatalogEntry>> = {
  G07: {
    severity: "warning",
    title: "元件接到了 VIN 或 3.3V（课程未这样用）",
    suggestion: "课程在 UNO 上使用的是 5V 和 GND；如接 3.3V 或 VIN 请确认是否有意这样做。",
  },
  U01: {
    severity: "warning",
    title: "占用了 USB 串口引脚（D0 / D1）",
    suggestion: "数字脚 0（RX）和 1（TX）用于 USB 通信，接上元件可能导致 Mind+ 上传程序失败，建议改用其他数字脚。",
  },
  U02: {
    severity: "warning",
    title: "PWM 实验接到了非 PWM 引脚",
    suggestion: "UNO 上带 ~ 标记的 PWM 脚是 3、5、6、9、10、11，请改接到带 ~ 的引脚。",
  },
  L06: {
    severity: "warning",
    title: "LED 控制脚号与所选课程实验不一致",
    suggestion: "如按课程程序运行，请把 LED 接到实验脚号表指定的控制脚。",
  },
  R04: {
    severity: "warning",
    title: "RGB 引脚号与课程不一致",
    suggestion: "如按课程程序运行，请按实验脚号表接线。",
  },
  B02: {
    severity: "warning",
    title: "按钮输入脚缺少下拉电阻",
    suggestion: "在按钮读入的脚与 GND 之间加一只 220Ω 下拉电阻，避免未按下时乱触发。",
  },
  B04: {
    severity: "info",
    title: "按钮下拉电阻阻值与课程不同",
    suggestion: "第 5 周课程使用 220Ω 下拉电阻（若使用 10kΩ 通常也能正常工作）。",
  },
  P02: {
    severity: "warning",
    title: "光敏分压电阻阻值与课程不同",
    suggestion: "改用 10kΩ（棕黑橙金）电阻做分压，不要误用 220Ω。",
  },
  P04: {
    severity: "error",
    title: "光敏分压电路缺少电源或 GND",
    suggestion: "确认分压回路完整：5V 经 10kΩ 电阻到分压点（A0 与光敏长脚），光敏短脚接 GND。",
  },
  T01: {
    severity: "error",
    title: "LM35 电源或地引脚接错",
    suggestion: "字样面朝自己时，从左到右应依次为 5V、A0、GND。5V 与 GND 接反可能发烫，通电前请再次核对。",
  },
  K01: {
    severity: "error",
    title: "电位器两端未分别接电源和 GND",
    suggestion: "把电位器左右两端分别接到 5V 和 GND。",
  },
  C01: {
    severity: "warning",
    title: "引脚号与所选课程实验不同",
    suggestion: "若打算直接运行课程积木程序，请按实验脚号表接线。",
  },
  S01: {
    severity: "error",
    title: "舵机红线接到了板载 5V（违反第 9 周规则）",
    suggestion: "请改接到独立稳压约 5V 电源的正极，并把外接电源负极与 UNO 的 GND 共地。",
  },
  S02: {
    severity: "error",
    title: "舵机红线接到了 VIN（课程禁止）",
    suggestion: "课程禁止把舵机电源接到 VIN，请改用独立稳压约 5V 电源并与 UNO 共地。",
  },
  S03: {
    severity: "error",
    title: "舵机电源接到了信号脚（GPIO）",
    suggestion: "舵机不能由 GPIO 供电，请把红线接到独立稳压约 5V 电源的正极，并与 UNO 共地。",
  },
  S09: {
    severity: "warning",
    title: "舵机信号脚号与课程不同",
    suggestion: "课程使用数字脚 9 控制舵机。",
  },
};

const unoRules: readonly BoardRule[] = [
  ({ circuit, graph, power }, { add }) => {
    const servoVcc = new Set<string>();
    for (const comp of circuit.components) {
      if (comp.type !== "servo") continue;
      const net = getNetForTerminal(graph, comp.id, "vcc");
      if (net) servoVcc.add(net.id);
    }
    for (const net of graph.nets.values()) {
      const active = net.wireIds.length > 0 || net.componentPins.length > 0;
      if (!active) continue;
      const aux = power.boardPower(net.identities, "aux");
      if (!aux) continue;
      if (servoVcc.has(net.id) && aux.name === "VIN") continue;
      add("G07", `这里接到了 ${aux.name}，课程在 UNO 上使用的是 5V 和 GND，请确认是否有意这样做。`, {
        wireIds: net.wireIds,
        nodeIds: net.nodeIds,
        componentIds: net.componentPins.map((p) => p.componentId),
      });
    }
  },
  ({ circuit, graph, power }, { add }) => {
    void circuit;
    for (const net of graph.nets.values()) {
      const active = net.wireIds.length > 0 || net.componentPins.length > 0;
      if (!active) continue;
      const serial = power.signalsOf(net.identities, "usb-serial");
      if (serial.length === 0) continue;
      add("U01", `电路接到了 ${serial.map((s) => s.silkscreen).join("、")}。数字脚 0（RX）和 1（TX）用于 USB 通信，插线可能影响 Mind+ 程序上传。`, {
        wireIds: net.wireIds,
        nodeIds: net.nodeIds,
        componentIds: net.componentPins.map((p) => p.componentId),
      });
    }
  },
  ({ circuit, graph, power, course }, { add }) => {
    if (!course?.requiresPwmPins) return;
    for (const comp of circuit.components) {
      if (comp.type !== "led" && comp.type !== "rgb-led") continue;
      const pinKeys: readonly string[] =
        comp.type === "led"
          ? ["anode"]
          : (["R", "G", "B"] as const)
              .map((role) => getRgbPinKey(comp, role))
              .filter((k): k is string => k !== undefined);
      for (const key of pinKeys) {
        const att = (comp.pins as Record<string, { nodeId: string | null }>)[key];
        if (!att?.nodeId) continue;
        const net = getNetForPin(graph, comp.id, key);
        if (!net) continue;
        const reachable = [net, ...traceThroughResistors(graph, net.id).map((p) => ({ identities: p.identities }))];
        const signals = reachable.flatMap((n) => power.signals(n.identities));
        if (signals.length === 0) continue;
        if (!signals.some((s) => s.signals.includes("pwm"))) {
          add("U02", `${comp.type === "led" ? "LED" : "RGB"} 接在脚 ${signals[0]!.silkscreen}，它不是带 ~ 标记的 PWM 脚，呼吸灯/调光无法正常生效。`, {
            componentIds: [comp.id],
          });
        }
      }
    }
  },
  ({ circuit, graph, power }, { add }) => {
    for (const comp of circuit.components) {
      if (comp.type !== "servo") continue;
      const net = getNetForTerminal(graph, comp.id, "vcc");
      if (!net || net.wireIds.length === 0) continue;
      const aux = power.boardPower(net.identities, "aux");
      if (aux) {
        add("S02", `舵机红线接到了 ${aux.name}。课程禁止把舵机电源接到 ${aux.name}，请改用独立稳压约 5V 电源并与 UNO 共地。`, {
          componentIds: [comp.id],
          wireIds: net.wireIds,
          suggestion: "改接到独立稳压约 5V 电源的正极，并与 UNO 共地。",
        });
      }
    }
  },
];

const RGB_KEYS = ["p1", "p2", "p3", "p4"] as const;

function getRgbPinKey(comp: RgbLedComponent, role: "R" | "G" | "B"): string | undefined {
  const idx = comp.props.pinOrder.indexOf(role);
  return idx >= 0 ? RGB_KEYS[idx]! : undefined;
}

export { unoRules };
