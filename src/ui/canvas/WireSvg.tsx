import type { BoardProfile, ComponentInstance, Point, Wire, WireId } from "../../domain/types";
import { buildWirePathD, resolveEndpointPosition } from "../../state/snapping";
import { WIRE_COLOR_MAP } from "./colors";

export interface WireSvgProps {
  wire: Wire;
  board: BoardProfile;
  components: readonly ComponentInstance[];
  selected: boolean;
  netHighlighted: boolean;
  issueHighlighted: boolean;
  ghost?: boolean;
  readonly?: boolean;
  wireMode?: boolean;
  allowEndpointDrag?: boolean;
  onSelect?: (wireId: WireId, e: React.PointerEvent) => void;
  onDoubleClickWire?: (wire: Wire, e: React.MouseEvent) => void;
  onEndpointPointerDown?: (
    wire: Wire,
    end: "from" | "to",
    e: React.PointerEvent,
  ) => void;
  onControlPointPointerDown?: (
    wire: Wire,
    index: number,
    e: React.PointerEvent,
  ) => void;
  onControlPointDoubleClick?: (
    wire: Wire,
    index: number,
    e: React.MouseEvent,
  ) => void;
}

export function WireSvg({
  wire,
  board,
  components,
  selected,
  netHighlighted,
  issueHighlighted,
  ghost = false,
  readonly = false,
  wireMode = false,
  allowEndpointDrag = true,
  onSelect,
  onDoubleClickWire,
  onEndpointPointerDown,
  onControlPointPointerDown,
  onControlPointDoubleClick,
}: WireSvgProps) {
  const start = resolveEndpointPosition(board, components, wire.from);
  const end = resolveEndpointPosition(board, components, wire.to);
  const d = buildWirePathD(start, end, wire.controlPoints);
  const meta = WIRE_COLOR_MAP[wire.color];
  const isWhite = wire.color === "white";
  const bodyInteractive = !ghost && !readonly && !wireMode;

  const midPoint: Point =
    wire.controlPoints.length > 0
      ? wire.controlPoints[Math.floor(wire.controlPoints.length / 2)]!
      : { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };

  return (
    <g opacity={ghost ? 0.38 : 1} pointerEvents="none">
      {bodyInteractive && (
        <path
          d={d}
          fill="none"
          stroke="transparent"
          strokeWidth={14}
          strokeLinecap="round"
          pointerEvents="stroke"
          style={{ cursor: "pointer" }}
          onPointerDown={(e) => {
            e.stopPropagation();
            onSelect?.(wire.id, e);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            onDoubleClickWire?.(wire, e);
          }}
        />
      )}

      {(selected || netHighlighted || issueHighlighted) && !ghost && (
        <path
          d={d}
          fill="none"
          stroke={
            issueHighlighted
              ? "#ef4444"
              : selected
                ? "#0284c7"
                : "#10b981"
          }
          strokeWidth={10}
          strokeOpacity={0.35}
          strokeLinecap="round"
          pointerEvents="none"
        />
      )}

      <path
        d={d}
        fill="none"
        stroke="rgba(15,23,42,0.22)"
        strokeWidth={5.2}
        strokeLinecap="round"
        transform="translate(1, 2)"
        pointerEvents="none"
      />

      {isWhite && (
        <path
          d={d}
          fill="none"
          stroke="#94a3b8"
          strokeWidth={5.6}
          strokeLinecap="round"
          pointerEvents="none"
        />
      )}

      <path
        d={d}
        fill="none"
        stroke={meta.stroke}
        strokeWidth={4.2}
        strokeLinecap="round"
        pointerEvents="none"
      />

      <path
        d={d}
        fill="none"
        stroke={meta.highlight}
        strokeWidth={1.1}
        strokeOpacity={0.55}
        strokeLinecap="round"
        pointerEvents="none"
      />

      {(
        [
          { end: "from" as const, pt: start, ep: wire.from },
          { end: "to" as const, pt: end, ep: wire.to },
        ] as const
      ).map(({ end: endKey, pt, ep }) => {
        const canGrabEndpoint =
          !ghost &&
          !readonly &&
          allowEndpointDrag &&
          (!wireMode || ep.kind !== "terminal");

        return (
          <g key={endKey}>
            {canGrabEndpoint && (
              <circle
                cx={pt.x}
                cy={pt.y}
                r={12}
                fill="transparent"
                pointerEvents="all"
                style={{ cursor: "grab" }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelect?.(wire.id, e);
                  onEndpointPointerDown?.(wire, endKey, e);
                }}
              />
            )}
            <circle
              cx={pt.x}
              cy={pt.y}
              r={selected ? 6.5 : 4.5}
              fill={selected ? "#ffffff" : meta.stroke}
              stroke={selected ? "#0284c7" : "#0f172a"}
              strokeWidth={selected ? 2.4 : 1.2}
              pointerEvents="none"
            />
            {selected && (
              <circle
                cx={pt.x}
                cy={pt.y}
                r={2.5}
                fill={meta.stroke}
                pointerEvents="none"
              />
            )}
          {ep.kind === "floating" && !ghost && (
            <g pointerEvents="none">
              <circle
                cx={pt.x}
                cy={pt.y}
                r={8.5}
                fill="rgba(249,115,22,0.2)"
                stroke="#ea580c"
                strokeWidth={1.6}
                strokeDasharray="2.5 2"
              />
              <path
                d={`M ${pt.x - 2.6} ${pt.y - 2.6} L ${pt.x + 2.6} ${pt.y + 2.6} M ${pt.x + 2.6} ${pt.y - 2.6} L ${pt.x - 2.6} ${pt.y + 2.6}`}
                stroke="#ea580c"
                strokeWidth={1.5}
                strokeLinecap="round"
              />
            </g>
          )}
          </g>
        );
      })}

      {selected &&
        bodyInteractive &&
        wire.controlPoints.map((cp, idx) => (
          <g
            key={idx}
            pointerEvents="all"
            style={{ cursor: "grab" }}
            onPointerDown={(e) => {
              e.stopPropagation();
              onControlPointPointerDown?.(wire, idx, e);
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              onControlPointDoubleClick?.(wire, idx, e);
            }}
          >
            <circle
              cx={cp.x}
              cy={cp.y}
              r={7}
              fill="#ffffff"
              stroke="#0284c7"
              strokeWidth={2.2}
            />
            <circle cx={cp.x} cy={cp.y} r={2.2} fill="#0284c7" />
          </g>
        ))}

      {wire.label && !ghost && (
        <g pointerEvents="none">
          <rect
            x={midPoint.x - wire.label.length * 4.5 - 6}
            y={midPoint.y - 18}
            width={wire.label.length * 9 + 12}
            height={16}
            rx={4}
            fill="rgba(255,255,255,0.92)"
            stroke="#cbd5e1"
            strokeWidth={1}
          />
          <text
            x={midPoint.x}
            y={midPoint.y - 7}
            textAnchor="middle"
            fontSize={9.5}
            fontWeight={700}
            fill="#0f172a"
          >
            {wire.label}
          </text>
        </g>
      )}
    </g>
  );
}
