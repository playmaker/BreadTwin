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
        silkscreen: `${col}T${row}`,
        displayName: `${labelPrefix} 第 ${col} 列 上侧第 ${row} 行`,
        x,
        y,
        maxConnections: 1,
        railGroupId: `${prefix}:c${col}:top`,
        breadboardPos: { col, half: "top", row },
      });
    }

    for (let row = 1; row <= config.rowsPerHalf; row += 1) {
      const y = config.bottomOriginY + (row - 1) * config.pitch;
      nodes.push({
        id: nodeId(`${prefix}:c${col}:b${row}`),
        kind: "breadboard-hole",
        silkscreen: `${col}B${row}`,
        displayName: `${labelPrefix} 第 ${col} 列 下侧第 ${row} 行`,
        x,
        y,
        maxConnections: 1,
        railGroupId: `${prefix}:c${col}:bot`,
        breadboardPos: { col, half: "bottom", row },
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
        const segment =
          config.powerRailSplit === true
            ? col <= splitCol
              ? ":left"
              : ":right"
            : "";
        const segmentLabel =
          config.powerRailSplit === true
            ? col <= splitCol
              ? "左段"
              : "右段"
            : "";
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
