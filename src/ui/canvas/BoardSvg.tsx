import type { ConnectivityGraph } from "../../domain/connectivity/analyze";
import type { BoardNode, BoardProfile, NetId, NodeId } from "../../domain/types";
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
  if (node.capabilities?.pwm && node.capabilities.pinNumber) {
    return `~${node.capabilities.pinNumber}`;
  }
  if (node.silkscreen === "D1") return "1 TX";
  if (node.silkscreen === "D0") return "0 RX";
  if (node.silkscreen.startsWith("D") && /^D\d+$/.test(node.silkscreen)) {
    return node.silkscreen.slice(1);
  }
  return node.silkscreen;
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

  // Build active net color map when showAllNets is toggled on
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

  // Group breadboard columns for clean coordinate labels and subtle half-row connection strip highlight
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

  const rowYsTop = Array.from(
    new Set(bbHoles.filter((h) => h.breadboardPos?.half === "top").map((h) => h.y)),
  ).sort((a, b) => a - b);
  const rowYsBot = Array.from(
    new Set(bbHoles.filter((h) => h.breadboardPos?.half === "bottom").map((h) => h.y)),
  ).sort((a, b) => a - b);

  return (
    <g className="breadtwin-board">
      {/* UNO R3 base PCB */}
      {visual.unoPcb && (
        <g>
          <rect
            x={visual.unoPcb.x + 4}
            y={visual.unoPcb.y + 6}
            width={visual.unoPcb.width}
            height={visual.unoPcb.height}
            rx={visual.unoPcb.rx ?? 12}
            fill="rgba(15, 23, 42, 0.14)"
          />
          <rect
            x={visual.unoPcb.x}
            y={visual.unoPcb.y}
            width={visual.unoPcb.width}
            height={visual.unoPcb.height}
            rx={visual.unoPcb.rx ?? 12}
            fill="#0e5b6e"
            stroke="#083d4b"
            strokeWidth={2}
          />
          {/* Mounting screw holes */}
          {[
            { cx: visual.unoPcb.x + 20, cy: visual.unoPcb.y + 20 },
            { cx: visual.unoPcb.x + visual.unoPcb.width - 20, cy: visual.unoPcb.y + 20 },
            { cx: visual.unoPcb.x + 20, cy: visual.unoPcb.y + visual.unoPcb.height - 20 },
            { cx: visual.unoPcb.x + visual.unoPcb.width - 20, cy: visual.unoPcb.y + visual.unoPcb.height - 20 },
          ].map((m, i) => (
            <circle
              key={i}
              cx={m.cx}
              cy={m.cy}
              r={6.5}
              fill="#e2e8f0"
              stroke="#ca8a04"
              strokeWidth={2}
            />
          ))}
        </g>
      )}

      {/* USB-B port & DC barrel jack on left */}
      {visual.usbPort && (
        <g>
          <rect
            x={visual.usbPort.x}
            y={visual.usbPort.y}
            width={visual.usbPort.width}
            height={visual.usbPort.height}
            rx={visual.usbPort.rx ?? 4}
            fill="#cbd5e1"
            stroke="#64748b"
            strokeWidth={1.8}
          />
          <rect
            x={visual.usbPort.x + 4}
            y={visual.usbPort.y + 10}
            width={visual.usbPort.width - 14}
            height={visual.usbPort.height - 20}
            rx={2}
            fill="#94a3b8"
            opacity={0.5}
          />
          <text
            x={visual.usbPort.x + visual.usbPort.width / 2 - 4}
            y={visual.usbPort.y + visual.usbPort.height / 2 + 16}
            textAnchor="middle"
            fontSize={8.5}
            fill="#334155"
            fontWeight={700}
          >
            仅供电
          </text>
        </g>
      )}

      {visual.dcJack && (
        <g>
          <rect
            x={visual.dcJack.x}
            y={visual.dcJack.y}
            width={visual.dcJack.width}
            height={visual.dcJack.height}
            rx={visual.dcJack.rx ?? 4}
            fill="#1e293b"
            stroke="#0f172a"
            strokeWidth={1.8}
          />
          <circle
            cx={visual.dcJack.x + 12}
            cy={visual.dcJack.y + visual.dcJack.height / 2}
            r={7}
            fill="#475569"
          />
        </g>
      )}

      {/* Prototype Shield PCB overlay */}
      {visual.shieldPcb && (
        <rect
          x={visual.shieldPcb.x}
          y={visual.shieldPcb.y}
          width={visual.shieldPcb.width}
          height={visual.shieldPcb.height}
          rx={visual.shieldPcb.rx ?? 10}
          fill="#1b3a4b"
          stroke="#38bdf8"
          strokeOpacity={0.32}
          strokeWidth={1.5}
        />
      )}

      {/* Decorative shield reset tactile button & status LED hints */}
      <g opacity={0.85}>
        <rect x={120} y={248} width={34} height={34} rx={5} fill="#cbd5e1" stroke="#475569" strokeWidth={1.2} />
        <circle cx={137} cy={265} r={9} fill="#ef4444" stroke="#991b1b" strokeWidth={1.2} />
        <text x={137} y={296} textAnchor="middle" fontSize={9.5} fill="#cbd5e1" fontWeight={600}>
          RESET
        </text>
        <circle cx={137} cy={328} r={4} fill="#22c55e" />
        <text x={137} y={342} textAnchor="middle" fontSize={8.5} fill="#94a3b8">
          ON
        </text>
      </g>

      {/* Header banks */}
      {visual.headerBanks.map((bank) => {
        const labelX =
          bank.orientation === "horizontal"
            ? bank.rect.x + bank.rect.width / 2
            : bank.rect.x + bank.rect.width / 2;
        const labelY =
          bank.labelPosition === "top"
            ? bank.rect.y - 8
            : bank.labelPosition === "bottom"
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

      {/* Mini Breadboard body */}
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
          {/* Center IC trench */}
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

          {/* Connected 5-hole half-row highlight pills */}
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

          {/* Column & Row coordinate labels */}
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
                  上{idx + 1}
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
                  下{idx + 1}
                </text>
              ))}
            </g>
          )}
        </g>
      )}

      {/* External workbench zone for Servo & External 5V PSU */}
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

      {/* Board silkscreen titles */}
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

      {/* Board pins & breadboard holes */}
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

        // Determine silkscreen label placement for board pins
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
            {/* Generous invisible hit area for effortless magnetic clicking */}
            <circle cx={node.x} cy={node.y} r={isHole ? 9.5 : 11} fill="transparent" />

            {/* Highlight halo */}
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

            {/* Physical socket square */}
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
                isHalfHighlight
                  ? "#0284c7"
                  : isHole
                    ? "#94a3b8"
                    : node.capabilities?.power5V
                      ? "#f87171"
                      : node.capabilities?.analog
                        ? "#60a5fa"
                        : "#cbd5e1"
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

            {/* Board pin silkscreen labels */}
            {!isHole && isTopPin && (
              <text
                x={node.x}
                y={node.y + 23}
                textAnchor="middle"
                fontSize={9.5}
                fontWeight={700}
                fill={
                  node.capabilities?.pwm
                    ? "#fde047"
                    : node.capabilities?.usbSerial
                      ? "#fdba74"
                      : "#f8fafc"
                }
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
                fill={
                  node.capabilities?.power5V
                    ? "#fca5a5"
                    : node.capabilities?.analog
                      ? "#93c5fd"
                      : "#f8fafc"
                }
                pointerEvents="none"
              >
                {pinShortSilkscreen(node)}
              </text>
            )}
            {!isHole && isRightPin && (
              <text
                x={node.x + (node.capabilities?.power5V ? -16 : 16)}
                y={node.y + 3.5}
                textAnchor={node.capabilities?.power5V ? "end" : "start"}
                fontSize={8.5}
                fontWeight={700}
                fill={node.capabilities?.power5V ? "#fca5a5" : "#cbd5e1"}
                pointerEvents="none"
              >
                {node.capabilities?.power5V ? "+" : "-"}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}
