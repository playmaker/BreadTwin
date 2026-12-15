import type { ConnectivityGraph } from "../../domain/connectivity/analyze";
import type { BoardNode, BoardProfile, NetId, NodeId, VisualPrimitive } from "../../domain/types";
import { colorForNetIndex } from "./colors";

export interface BoardSvgProps {
  board: BoardProfile;
  graph: ConnectivityGraph;
  showLabels: boolean;
  showAllNets: boolean;
  halfRowHighlightIds: ReadonlySet<NodeId>;
  netHighlightIds: ReadonlySet<NodeId>;
  issueNodeIds: ReadonlySet<NodeId>;
  hoveredNodeId: NodeId | null;
  focusedNodeId: NodeId | null;
  readonly?: boolean;
  onNodePointerDown?: (node: BoardNode, e: React.PointerEvent) => void;
  onNodePointerEnter?: (node: BoardNode) => void;
  onNodePointerLeave?: (node: BoardNode) => void;
}

function bankFill(color: "black" | "red" | "blue" | "green"): string {
  switch (color) {
    case "red":
      return "#b91c1c";
    case "blue":
      return "#1d4ed8";
    case "green":
      return "#15803d";
    case "black":
      return "#1e293b";
  }
}

function pinShortSilkscreen(node: BoardNode): string {
  const caps = node.capabilities;
  if (caps?.signals?.includes("usb-serial") && caps.pinNumber) return `${caps.pinNumber} ${caps.pinNumber === "0" ? "RX" : "TX"}`;
  if (caps?.signals?.includes("pwm") && caps.pinNumber) return `~${caps.pinNumber}`;
  return node.silkscreen;
}

function pinStroke(node: BoardNode): string {
  const p = node.capabilities?.power;
  if (p === "logic") return "#f87171";
  if (p === "aux") return "#fbbf24";
  if (p === "gnd") return "#94a3b8";
  if (node.capabilities?.signals?.includes("analog")) return "#60a5fa";
  return "#cbd5e1";
}

function pinLabelFill(node: BoardNode): string {
  const caps = node.capabilities;
  if (caps?.signals?.includes("usb-serial")) return "#fdba74";
  if (caps?.signals?.includes("pwm")) return "#fde047";
  if (caps?.power) return caps.power === "logic" ? "#fca5a5" : caps.power === "aux" ? "#fde68a" : "#e2e8f0";
  if (caps?.signals?.includes("analog")) return "#93c5fd";
  return "#f8fafc";
}

function Primitive({ p }: { p: VisualPrimitive }) {
  switch (p.kind) {
    case "rect":
      return (
        <g>
          <rect x={p.rect.x} y={p.rect.y} width={p.rect.width} height={p.rect.height} rx={p.rx ?? 0} fill={p.fill} stroke={p.stroke} strokeWidth={p.strokeWidth} strokeDasharray={p.dashed ? p.dashPattern ?? "6 5" : undefined} pointerEvents="none" />
          {p.label && (
            <text x={p.rect.x + p.rect.width / 2} y={p.rect.y + p.rect.height / 2 + (p.labelDy ?? 0)} textAnchor="middle" fontSize={p.labelSize ?? 10} fontWeight={p.labelWeight ?? "bold"} fill={p.labelFill ?? "#ffffff"} pointerEvents="none">
              {p.label}
            </text>
          )}
        </g>
      );
    case "circle":
      return <circle cx={p.cx} cy={p.cy} r={p.r} fill={p.fill} stroke={p.stroke} strokeWidth={p.strokeWidth} pointerEvents="none" />;
    case "text":
      return (
        <text x={p.x} y={p.y} textAnchor={p.anchor ?? "start"} fontSize={p.size ?? 11} fontWeight={p.weight ?? "normal"} fill={p.color ?? "#e2e8f0"} pointerEvents="none" transform={p.rotate ? `rotate(${p.rotate} ${p.x} ${p.y})` : undefined}>
          {p.text}
        </text>
      );
    case "led-matrix":
      return (
        <g pointerEvents="none">
          {Array.from({ length: 25 }, (_, i) => {
            const col = i % 5;
            const row = Math.floor(i / 5);
            const lit = p.lit !== undefined && i === p.lit;
            return <rect key={i} x={p.x + col * (p.size + p.gap)} y={p.y + row * (p.size + p.gap)} width={p.size} height={p.size} rx={1.5} fill={lit ? "#fde68a" : "#1e293b"} stroke="#0f172a" strokeWidth={0.8} />;
          })}
        </g>
      );
  }
}

export function BoardSvg({
  board,
  graph,
  showLabels,
  showAllNets,
  halfRowHighlightIds,
  netHighlightIds,
  issueNodeIds,
  hoveredNodeId,
  focusedNodeId,
  readonly = false,
  onNodePointerDown,
  onNodePointerEnter,
  onNodePointerLeave,
}: BoardSvgProps) {
  const { visual } = board;

  const activeNetColor = new Map<NetId, string>();
  if (showAllNets) {
    let idx = 0;
    for (const net of graph.nets.values()) {
      const hasConnection =
        net.wireIds.length > 0 ||
        net.componentPins.length > 0 ||
        net.terminalRefs.length > 0;
      if (hasConnection) {
        activeNetColor.set(net.id, colorForNetIndex(idx++));
      }
    }
  }

  const bbHoles = board.nodes.filter((n) => n.kind === "breadboard-hole");
  const colsMap = new Map<
    number,
    { x: number; topYMin: number; topYMax: number; botYMin: number; botYMax: number; topHighlighted: boolean; botHighlighted: boolean }
  >();
  for (const h of bbHoles) {
    const pos = h.breadboardPos;
    if (!pos) continue;
    let entry = colsMap.get(pos.col);
    if (!entry) {
      entry = {
        x: h.x,
        topYMin: Infinity,
        topYMax: -Infinity,
        botYMin: Infinity,
        botYMax: -Infinity,
        topHighlighted: false,
        botHighlighted: false,
      };
      colsMap.set(pos.col, entry);
    }
    if (pos.half === "top") {
      entry.topYMin = Math.min(entry.topYMin, h.y);
      entry.topYMax = Math.max(entry.topYMax, h.y);
      if (halfRowHighlightIds.has(h.id)) entry.topHighlighted = true;
    } else {
      entry.botYMin = Math.min(entry.botYMin, h.y);
      entry.botYMax = Math.max(entry.botYMax, h.y);
      if (halfRowHighlightIds.has(h.id)) entry.botHighlighted = true;
    }
  }

  const rowLabelFor = (half: "top" | "bottom", idx: number): string => {
    const hole = bbHoles.find((h) => h.breadboardPos?.half === half && h.breadboardPos.row === idx + 1);
    return hole?.breadboardPos?.rowLabel ?? `${half === "top" ? "上" : "下"}${idx + 1}`;
  };
  const rowYsTop = Array.from(
    new Set(bbHoles.filter((h) => h.breadboardPos?.half === "top").map((h) => h.y)),
  ).sort((a, b) => a - b);
  const rowYsBot = Array.from(
    new Set(bbHoles.filter((h) => h.breadboardPos?.half === "bottom").map((h) => h.y)),
  ).sort((a, b) => a - b);

  return (
    <g className="breadtwin-board">
      {visual.primitives.map((p) => (
        <Primitive key={p.id} p={p} />
      ))}

      {visual.headerBanks.map((bank) => {
        const labelX = bank.rect.x + bank.rect.width / 2;
        const labelY =
          bank.labelPosition === "bottom"
            ? bank.rect.y + bank.rect.height + 16
            : bank.rect.y - 8;
        return (
          <g key={bank.id}>
            <rect
              x={bank.rect.x}
              y={bank.rect.y}
              width={bank.rect.width}
              height={bank.rect.height}
              rx={bank.rect.rx ?? 4}
              fill={bankFill(bank.color)}
              stroke="#0f172a"
              strokeWidth={1.4}
            />
            <text
              x={labelX}
              y={labelY}
              textAnchor="middle"
              fontSize={10}
              fontWeight={700}
              fill={
                bank.color === "red"
                  ? "#fca5a5"
                  : bank.color === "blue"
                    ? "#93c5fd"
                    : "#e2e8f0"
              }
            >
              {bank.label}
            </text>
          </g>
        );
      })}

      {visual.breadboard && (
        <g>
          <rect
            x={visual.breadboard.body.x + 2}
            y={visual.breadboard.body.y + 4}
            width={visual.breadboard.body.width}
            height={visual.breadboard.body.height}
            rx={visual.breadboard.body.rx ?? 8}
            fill="rgba(15, 23, 42, 0.25)"
          />
          <rect
            x={visual.breadboard.body.x}
            y={visual.breadboard.body.y}
            width={visual.breadboard.body.width}
            height={visual.breadboard.body.height}
            rx={visual.breadboard.body.rx ?? 8}
            fill="#f8f6f0"
            stroke="#cbd5e1"
            strokeWidth={1.6}
          />
          <rect
            x={visual.breadboard.trench.x + 2}
            y={visual.breadboard.trench.y}
            width={visual.breadboard.trench.width - 4}
            height={visual.breadboard.trench.height}
            rx={visual.breadboard.trench.rx ?? 3}
            fill="#e5e1d8"
            stroke="#d4cfc2"
            strokeWidth={1}
          />
          <text
            x={visual.breadboard.trench.x + visual.breadboard.trench.width / 2}
            y={visual.breadboard.trench.y + visual.breadboard.trench.height / 2 + 4}
            textAnchor="middle"
            fontSize={10}
            fill="#78716c"
            fontWeight={600}
            letterSpacing="1.5"
          >
            中间凹槽（上下互不相通）
          </text>

          {(visual.breadboard.powerRailLines ?? []).map((l, i) => (
            <line key={`rail-line-${i}`} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={l.kind === "pos" ? "#dc2626" : "#2563eb"} strokeWidth={2} strokeOpacity={0.55} pointerEvents="none" />
          ))}

          {Array.from(colsMap.entries()).map(([col, c]) => (
            <g key={`strip-${col}`}>
              {c.topHighlighted && (
                <rect
                  x={c.x - 8}
                  y={c.topYMin - 8}
                  width={16}
                  height={c.topYMax - c.topYMin + 16}
                  rx={6}
                  fill="rgba(14, 165, 233, 0.25)"
                  stroke="#0284c7"
                  strokeWidth={1.5}
                />
              )}
              {c.botHighlighted && (
                <rect
                  x={c.x - 8}
                  y={c.botYMin - 8}
                  width={16}
                  height={c.botYMax - c.botYMin + 16}
                  rx={6}
                  fill="rgba(14, 165, 233, 0.25)"
                  stroke="#0284c7"
                  strokeWidth={1.5}
                />
              )}
            </g>
          ))}

          {showLabels && (
            <g className="breadboard-coords" pointerEvents="none">
              {Array.from(colsMap.entries()).map(([col, c]) => (
                <g key={`col-lbl-${col}`}>
                  <text
                    x={c.x}
                    y={visual.breadboard!.columnLabelsY.top}
                    textAnchor="middle"
                    fontSize={9.5}
                    fontWeight={600}
                    fill="#64748b"
                  >
                    {col}
                  </text>
                  <text
                    x={c.x}
                    y={visual.breadboard!.columnLabelsY.bottom}
                    textAnchor="middle"
                    fontSize={9.5}
                    fontWeight={600}
                    fill="#64748b"
                  >
                    {col}
                  </text>
                </g>
              ))}
              {rowYsTop.map((y, idx) => (
                <text
                  key={`rt-${idx}`}
                  x={(visual.breadboard!.rowLabelsX ?? 206) - 2}
                  y={y + 3.5}
                  textAnchor="middle"
                  fontSize={8.5}
                  fontWeight={600}
                  fill="#94a3b8"
                >
                  {rowLabelFor("top", idx)}
                </text>
              ))}
              {rowYsBot.map((y, idx) => (
                <text
                  key={`rb-${idx}`}
                  x={(visual.breadboard!.rowLabelsX ?? 206) - 2}
                  y={y + 3.5}
                  textAnchor="middle"
                  fontSize={8.5}
                  fontWeight={600}
                  fill="#94a3b8"
                >
                  {rowLabelFor("bottom", idx)}
                </text>
              ))}
            </g>
          )}
        </g>
      )}

      <g>
        <rect
          x={visual.workbenchZone.rect.x}
          y={visual.workbenchZone.rect.y}
          width={visual.workbenchZone.rect.width}
          height={visual.workbenchZone.rect.height}
          rx={visual.workbenchZone.rect.rx ?? 12}
          fill="#f8fafc"
          stroke="#cbd5e1"
          strokeWidth={1.6}
          strokeDasharray="6 5"
        />
        <text
          x={visual.workbenchZone.rect.x + 14}
          y={visual.workbenchZone.rect.y + 24}
          fontSize={12.5}
          fontWeight={700}
          fill="#334155"
        >
          {visual.workbenchZone.label}
        </text>
        <text
          x={visual.workbenchZone.rect.x + 14}
          y={visual.workbenchZone.rect.y + 42}
          fontSize={10.5}
          fill="#64748b"
        >
          {visual.workbenchZone.hint}
        </text>
      </g>

      {visual.silkscreenLabels.map((lbl, idx) => (
        <text
          key={`silk-${idx}`}
          x={lbl.x}
          y={lbl.y}
          textAnchor={lbl.anchor ?? "start"}
          fontSize={lbl.size ?? 11}
          fontWeight={lbl.weight ?? "normal"}
          fill={lbl.color ?? "#e2e8f0"}
          pointerEvents="none"
        >
          {lbl.text}
        </text>
      ))}

      {board.nodes.map((node) => {
        const isHole = node.kind === "breadboard-hole";
        const isHalfHighlight = halfRowHighlightIds.has(node.id);
        const isNetHighlight = netHighlightIds.has(node.id);
        const isIssue = issueNodeIds.has(node.id);
        const isHovered = hoveredNodeId === node.id;
        const isFocused = focusedNodeId === node.id;
        const netIdVal = graph.netByNode.get(node.id);
        const netColor =
          showAllNets && netIdVal ? activeNetColor.get(netIdVal) : undefined;
        const occupants = graph.nodeOccupancy.get(node.id) ?? [];
        const isOccupied = occupants.length > 0;
        const isOverloaded = occupants.length > node.maxConnections;

        const isTopPin = !isHole && node.y < 160;
        const isBottomPin = !isHole && node.y > 500;
        const isRightPin = !isHole && !isTopPin && !isBottomPin;

        return (
          <g
            key={node.id}
            style={{ cursor: readonly ? "default" : "crosshair" }}
            onPointerDown={
              readonly ? undefined : (e) => onNodePointerDown?.(node, e)
            }
            onPointerEnter={
              readonly ? undefined : () => onNodePointerEnter?.(node)
            }
            onPointerLeave={
              readonly ? undefined : () => onNodePointerLeave?.(node)
            }
          >
            <circle cx={node.x} cy={node.y} r={isHole ? 9.5 : 11} fill="transparent" />

            {(isNetHighlight || isHalfHighlight || isHovered || isFocused || isIssue || isOverloaded || netColor) && (
              <circle
                cx={node.x}
                cy={node.y}
                r={isHole ? 8.5 : 9.5}
                fill={
                  isIssue || isOverloaded
                    ? "rgba(239, 68, 68, 0.30)"
                    : isFocused || isHovered
                      ? "rgba(14, 165, 233, 0.35)"
                      : isNetHighlight
                        ? "rgba(16, 185, 129, 0.28)"
                        : "transparent"
                }
                stroke={
                  isIssue || isOverloaded
                    ? "#ef4444"
                    : isFocused || isHovered
                      ? "#0284c7"
                      : isNetHighlight
                        ? "#10b981"
                        : netColor ?? "transparent"
                }
                strokeWidth={isIssue || isFocused || isHovered ? 2.2 : 1.8}
              />
            )}

            <rect
              x={node.x - (isHole ? 4.2 : 5)}
              y={node.y - (isHole ? 4.2 : 5)}
              width={isHole ? 8.4 : 10}
              height={isHole ? 8.4 : 10}
              rx={isHole ? 1.5 : 2}
              fill={
                isOccupied
                  ? "#0f172a"
                  : isHole
                    ? "#334155"
                    : "#0b1120"
              }
              stroke={
                isHalfHighlight ? "#0284c7" : isHole ? "#94a3b8" : pinStroke(node)
              }
              strokeWidth={1.1}
            />
            <rect
              x={node.x - 2}
              y={node.y - 2}
              width={4}
              height={4}
              rx={0.6}
              fill={isOccupied ? "#fbbf24" : "#1e293b"}
            />

            {!isHole && isTopPin && (
              <text
                x={node.x}
                y={node.y + 23}
                textAnchor="middle"
                fontSize={9.5}
                fontWeight={700}
                fill={pinLabelFill(node)}
                pointerEvents="none"
              >
                {pinShortSilkscreen(node)}
              </text>
            )}
            {!isHole && isBottomPin && (
              <text
                x={node.x}
                y={node.y - 16}
                textAnchor="middle"
                fontSize={9.5}
                fontWeight={700}
                fill={pinLabelFill(node)}
                pointerEvents="none"
              >
                {pinShortSilkscreen(node)}
              </text>
            )}
            {!isHole && isRightPin && (
              <text
                x={node.x + (node.capabilities?.power !== "gnd" ? -16 : 16)}
                y={node.y + 3.5}
                textAnchor={node.capabilities?.power !== "gnd" ? "end" : "start"}
                fontSize={8.5}
                fontWeight={700}
                fill={pinLabelFill(node)}
                pointerEvents="none"
              >
                {node.capabilities?.power === "gnd" ? "-" : "+"}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}
