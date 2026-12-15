import { nodeId, type BoardNode } from "../types";

export interface BreadboardPowerRailY {
  pos: number;
  neg: number;
}

export interface BreadboardNodesConfig {
  idPrefix?: string;
  labelPrefix?: string;
  originX: number;
  topOriginY: number;
  bottomOriginY: number;
  pitch: number;
  cols: number;
  rowsPerHalf: number;
  hasPowerRails?: boolean;
  powerRailSplit?: boolean;
  topPowerRailY?: BreadboardPowerRailY;
  bottomPowerRailY?: BreadboardPowerRailY;
  rowLabels?: readonly string[];
  railGroupSegments?: number;
}

function rowName(config: BreadboardNodesConfig, half: "top" | "bottom", row: number): string {
  const labels = config.rowLabels;
  if (!labels) return `${half === "top" ? "上" : "下"}侧第 ${row} 行`;
  const idx = half === "top" ? row - 1 : labels.length - row;
  return `第 ${labels[idx] ?? row} 行`;
}

function segmentOf(config: BreadboardNodesConfig, col: number): { id: string; label: string } {
  const segs = config.railGroupSegments;
  if (config.powerRailSplit === true) {
    const splitCol = Math.floor(config.cols / 2);
    return col <= splitCol ? { id: ":left", label: "左段" } : { id: ":right", label: "右段" };
  }
  if (segs && segs > 1) {
    const per = Math.ceil(config.cols / segs);
    const seg = Math.min(segs - 1, Math.floor((col - 1) / per));
    return { id: `:s${seg + 1}`, label: `第 ${seg + 1} 段` };
  }
  return { id: "", label: "" };
}

/**
 * Generates declarative breadboard hole nodes for mini (170-hole) or full-size
 * breadboards, including optional top/bottom power rails with optional mid-split.
 */
export function buildBreadboardNodes(config: BreadboardNodesConfig): BoardNode[] {
  const prefix = config.idPrefix ?? "bb";
  const labelPrefix = config.labelPrefix ?? "迷你面包板";
  const nodes: BoardNode[] = [];

  for (let col = 1; col <= config.cols; col += 1) {
    const x = config.originX + (col - 1) * config.pitch;

    for (let row = 1; row <= config.rowsPerHalf; row += 1) {
      const y = config.topOriginY + (row - 1) * config.pitch;
      nodes.push({
        id: nodeId(`${prefix}:c${col}:t${row}`),
        kind: "breadboard-hole",
        silkscreen: `${col}${config.rowLabels ? config.rowLabels[row - 1] : `T${row}`}`,
        displayName: `${labelPrefix} 第 ${col} 列 ${rowName(config, "top", row)}`,
        x,
        y,
        maxConnections: 1,
        railGroupId: `${prefix}:c${col}:top`,
        breadboardPos: { col, half: "top", row, ...(config.rowLabels ? { rowLabel: config.rowLabels[row - 1] } : {}) },
      });
    }

    for (let row = 1; row <= config.rowsPerHalf; row += 1) {
      const y = config.bottomOriginY + (row - 1) * config.pitch;
      nodes.push({
        id: nodeId(`${prefix}:c${col}:b${row}`),
        kind: "breadboard-hole",
        silkscreen: `${col}${config.rowLabels ? config.rowLabels[config.rowLabels.length - row] : `B${row}`}`,
        displayName: `${labelPrefix} 第 ${col} 列 ${rowName(config, "bottom", row)}`,
        x,
        y,
        maxConnections: 1,
        railGroupId: `${prefix}:c${col}:bot`,
        breadboardPos: { col, half: "bottom", row, ...(config.rowLabels ? { rowLabel: config.rowLabels[config.rowLabels.length - row] } : {}) },
      });
    }
  }

  if (config.hasPowerRails) {
    const splitCol = Math.floor(config.cols / 2);

    const addRailRow = (
      side: "top" | "bot",
      sideLabel: string,
      polarity: "pos" | "neg",
      polarityLabel: string,
      symbol: "+" | "-",
      y: number,
    ) => {
      for (let col = 1; col <= config.cols; col += 1) {
        const x = config.originX + (col - 1) * config.pitch;
        const { id: segment, label: segmentLabel } = segmentOf(config, col);
        void splitCol;
        nodes.push({
          id: nodeId(`${prefix}:rail:${side}:${polarity}:${col}`),
          kind: "breadboard-hole",
          silkscreen: `${side === "top" ? "T" : "B"}${symbol}${col}`,
          displayName: `${labelPrefix} ${sideLabel}${segmentLabel}${polarityLabel}电源轨 第 ${col} 孔`,
          x,
          y,
          maxConnections: 1,
          railGroupId: `${prefix}:rail:${side}:${polarity}${segment}`,
        });
      }
    };

    if (config.topPowerRailY) {
      addRailRow("top", "上侧", "pos", "正极(+)", "+", config.topPowerRailY.pos);
      addRailRow("top", "上侧", "neg", "负极(-)", "-", config.topPowerRailY.neg);
    }

    if (config.bottomPowerRailY) {
      addRailRow("bot", "下侧", "pos", "正极(+)", "+", config.bottomPowerRailY.pos);
      addRailRow("bot", "下侧", "neg", "负极(-)", "-", config.bottomPowerRailY.neg);
    }
  }

  return nodes;
}
