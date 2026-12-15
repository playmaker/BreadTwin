import type { BoardRule } from "../types";
import type { NodeId } from "../../types";
import type { RuleCatalogEntry } from "../../rules/types";
import { getNetForPin, getNetForTerminal } from "../../connectivity/analyze";

export const MICROBIT_RULE_CATALOG: Readonly<Record<string, RuleCatalogEntry>> = {
  M01: { severity: "error", title: "3V3 与 GND 短路", suggestion: "请先断电，检查这几根线。" },
  M02: { severity: "error", title: "扩展板 5V 与 GND 短路", suggestion: "请先断电，检查这几根线。" },
  M03: { severity: "error", title: "5V 与 micro:bit 3V3 直接连通", suggestion: "micro:bit 是 3.3V 的板子，接上 5V 可能损坏。请把 5V 这根线去掉，电路电源改用 3V3。" },
  M04: { severity: "error", title: "外接 5V 电源直接接到 micro:bit 引脚", suggestion: "micro:bit 引脚是 3.3V 的，不能直接接 5V。" },
  M05: { severity: "error", title: "5V 供电元件的输出接到了 micro:bit 引脚", suggestion: "电压可能超过 3.3V。请把元件的供电改接到 3V3。" },
  M06: { severity: "warning", title: "使用了扩展板 5V", suggestion: "micro:bit 的电路一般用 3V3 供电，请确认是否有意这样做。" },
  M07: { severity: "warning", title: "电源脚未接到 3V3 或任何电源", suggestion: "micro:bit 布局里电源正极是 3V3，请检查这里是否应该接到 3V3。" },
  M08: { severity: "info", title: "使用了与 LED 点阵共用的引脚", suggestion: "入门练习建议先用 P0、P1、P2。" },
  M09: { severity: "info", title: "使用了与板上按钮共用的引脚", suggestion: "按下按钮可能影响这个脚。" },
  M10: { severity: "warning", title: "使用了 P12（内部使用）", suggestion: "官方建议不要把 P12 作其他用途，请换一个脚。" },
  M11: { severity: "info", title: "使用了 P8 或 P9", suggestion: "P8、P9 可以配置为 NFC，默认关闭，一般可以当普通脚用。" },
  L06: { severity: "warning", title: "LED 引脚与课程不同", suggestion: "如按课程程序运行，请按实验脚号表接线。" },
  C01: { severity: "warning", title: "引脚号与所选课程实验不同", suggestion: "若打算直接运行课程积木程序，请按实验脚号表接线。" },
  S01: { severity: "error", title: "舵机红线接到了扩展板 5V", suggestion: "舵机要用独立稳压约 5V 电源供电，并和扩展板 GND 共地，不要用板上的电源。" },
  S02: { severity: "error", title: "舵机红线接到了扩展板 3V3", suggestion: "舵机要用独立稳压约 5V 电源供电，并和扩展板 GND 共地，不要用板上的电源。" },
  S03: { severity: "error", title: "舵机电源接到了 P 脚", suggestion: "舵机不能由 P 脚供电，请把红线接到独立稳压约 5V 电源的正极，并共地。" },
};

function is5v(id: { kind: string; role?: string; supplyType?: string }): boolean {
  if (id.kind === "board-power") return id.role === "aux";
  if (id.kind === "ext-pos") return id.supplyType === "regulated-5v";
  return false;
}

export const microbitRules: readonly BoardRule[] = [
  ({ circuit, graph, power }, { add }) => {
    for (const net of graph.nets.values()) {
      const active = net.wireIds.length > 0 || net.componentPins.length > 0;
      if (!active) continue;
      const ids = net.identities;
      const logic = power.boardPower(ids, "logic");
      const aux = power.boardPower(ids, "aux");
      const boardGnd = power.boardPower(ids, "gnd");
      const ext5v = power.extPos(ids).filter(is5v);
      const signals = power.signals(ids);

      if (logic && boardGnd && net.componentPins.length === 0) {
        add("M01", "3V3 和 GND 被直接连在一起了（短路）。请先断电，检查这几根线。", { wireIds: net.wireIds, nodeIds: net.nodeIds });
      }
      if (aux && boardGnd && net.componentPins.length === 0) {
        add("M02", "扩展板的 5V 和 GND 被直接连在一起了（短路）。", { wireIds: net.wireIds, nodeIds: net.nodeIds });
      }
      if ((aux || ext5v.length > 0) && logic) {
        const src = aux ? "扩展板的 5V" : "外接 5V 电源";
        add("M03", `${src}和 micro:bit 的 3V3 连在了一起。micro:bit 是 3.3V 的板子，接上 5V 可能损坏。请把 5V 这根线去掉，电路电源改用 3V3。`, { wireIds: net.wireIds, nodeIds: net.nodeIds });
      }
      if (ext5v.length > 0) {
        for (const s of signals) {
          add("M04", `外接 5V 电源接到了 ${s.silkscreen}。micro:bit 引脚是 3.3V 的，不能直接接 5V。`, { wireIds: net.wireIds, nodeIds: net.nodeIds });
        }
      }
      if (aux && signals.length > 0 && net.componentPins.length === 0) {
        for (const s of signals) {
          add("M04", `扩展板的 5V 接到了 ${s.silkscreen}。micro:bit 引脚是 3.3V 的，不能直接接 5V。`, { wireIds: net.wireIds, nodeIds: net.nodeIds });
        }
      }
    }

    for (const comp of circuit.components) {
      if (comp.type !== "potentiometer" && comp.type !== "photodiode") continue;
      const pins = comp.pins as Record<string, { nodeId: NodeId | null }>;
      const supplyKeys = comp.type === "potentiometer" ? ["left", "right"] : ["cathode"];
      const outputKeys = comp.type === "potentiometer" ? ["wiper"] : ["anode"];
      const on5v = supplyKeys.some((k) => {
        const att = pins[k];
        if (!att?.nodeId) return false;
        const net = getNetForPin(graph, comp.id, k);
        return Boolean(net && net.identities.some(is5v));
      });
      if (!on5v) continue;
      for (const k of outputKeys) {
        const att = pins[k];
        if (!att?.nodeId) continue;
        const net = getNetForPin(graph, comp.id, k);
        const sig = net ? power.signals(net.identities) : [];
        if (sig.length > 0) {
          add("M05", `这个元件用 5V 供电，它的输出接到了 ${sig[0]!.silkscreen}，电压可能超过 3.3V。请把元件的供电改接到 3V3。`, { componentIds: [comp.id], ...(att.nodeId ? { nodeIds: [att.nodeId] } : {}) });
        }
      }
    }

    let auxUsed = false;
    for (const net of graph.nets.values()) {
      if (net.componentPins.length > 0 && net.identities.some(is5v)) auxUsed = true;
    }
    if (auxUsed) {
      add("M06", "这里用了扩展板的 5V。micro:bit 的电路一般用 3V3 供电，请确认是否有意这样做。", {});
    }

    for (const comp of circuit.components) {
      if (comp.type !== "lm35" && comp.type !== "photodiode") continue;
      const pins = comp.pins as Record<string, { nodeId: NodeId | null }>;
      const key = comp.type === "lm35" ? "left" : "cathode";
      const att = pins[key];
      if (!att?.nodeId) continue;
      const net = getNetForPin(graph, comp.id, key);
      const hasPower = net ? net.identities.some((id) => power.isAnyPower(id)) : false;
      if (!hasPower) add("M07", "micro:bit 布局里电源正极是 3V3，请检查这里是否应该接到 3V3。", { componentIds: [comp.id] });
    }

    const reported = new Map<string, Set<string>>();
    for (const net of graph.nets.values()) {
      if (net.wireIds.length === 0 && net.componentPins.length === 0) continue;
      for (const s of power.signals(net.identities)) {
        const kind = s.signals.includes("shared-display") ? "M08"
          : s.signals.includes("shared-button") ? "M09"
          : s.signals.includes("reserved") ? "M10"
          : s.signals.includes("nfc") ? "M11" : null;
        if (!kind) continue;
        const seen = reported.get(kind) ?? new Set<string>();
        if (seen.has(s.silkscreen)) continue;
        seen.add(s.silkscreen);
        reported.set(kind, seen);
        const msg = kind === "M08" ? `${s.silkscreen} 和 micro:bit 的 LED 点阵共用，点阵工作时可能影响这个脚。入门练习建议先用 P0、P1、P2。`
          : kind === "M09" ? `${s.silkscreen} 和板上按钮共用，按下按钮可能影响这个脚。`
          : kind === "M10" ? "P12 是 micro:bit 内部使用的脚，官方建议不要作其他用途。请换一个脚。"
          : `${s.silkscreen} 可以配置为 NFC，默认关闭。一般可以当普通脚用。`;
        add(kind, msg, { wireIds: net.wireIds, nodeIds: net.nodeIds });
      }
    }
  },
  ({ circuit, graph, power }, { add }) => {
    for (const comp of circuit.components) {
      if (comp.type !== "servo") continue;
      const net = getNetForTerminal(graph, comp.id, "vcc");
      if (!net || net.wireIds.length === 0) continue;
      const logic = power.boardPower(net.identities, "logic");
      if (logic) {
        add("S02", `舵机红线接到了扩展板的 ${logic.name}。舵机要用独立稳压约 5V 电源供电，并和扩展板 GND 共地，不要用板上的电源。`, {
          componentIds: [comp.id],
          wireIds: net.wireIds,
          suggestion: "改接到独立稳压约 5V 电源的正极，并和扩展板 GND 共地。",
        });
      }
    }
  },
];
