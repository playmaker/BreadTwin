import {
  getLm35ElectricalPins,
  isBendableComponent,
  ohmsTo4BandColors,
} from "../../domain/components/catalog";
import { getComponentPinsEntries } from "../../domain/connectivity/analyze";
import { formatOhms, supplyTypeLabel } from "../../domain/rules/messages";
import type {
  ButtonComponent,
  BuzzerComponent,
  ComponentId,
  ComponentInstance,
  LedComponent,
  Lm35Component,
  PhotodiodeComponent,
  PinAttachment,
  PotentiometerComponent,
  PowerSupplyComponent,
  ResistorComponent,
  RgbLedComponent,
  ServoComponent,
} from "../../domain/types";
import { WIRE_COLOR_MAP } from "./colors";

export interface ComponentSvgProps {
  component: ComponentInstance;
  selected: boolean;
  issueHighlighted: boolean;
  ghost?: boolean;
  readonly?: boolean;
  onBodyPointerDown?: (comp: ComponentInstance, e: React.PointerEvent) => void;
  onPinPointerDown?: (
    comp: ComponentInstance,
    pinKey: string,
    e: React.PointerEvent,
  ) => void;
  onTerminalPointerDown?: (
    compId: ComponentId,
    pinKey: string,
    e: React.PointerEvent,
  ) => void;
}

function UnconnectedMarker({ x, y }: { x: number; y: number }) {
  return (
    <g pointerEvents="none">
      <circle
        cx={x}
        cy={y}
        r={7.5}
        fill="rgba(249, 115, 22, 0.18)"
        stroke="#ea580c"
        strokeWidth={1.6}
        strokeDasharray="2.5 2"
      />
      <path
        d={`M ${x - 2.6} ${y - 2.6} L ${x + 2.6} ${y + 2.6} M ${x + 2.6} ${y - 2.6} L ${x - 2.6} ${y + 2.6}`}
        stroke="#ea580c"
        strokeWidth={1.5}
        strokeLinecap="round"
      />
    </g>
  );
}

function BendPinHandle({
  pinKey,
  att,
  comp,
  selected,
  readonly,
  onPinPointerDown,
}: {
  pinKey: string;
  att: PinAttachment;
  comp: ComponentInstance;
  selected: boolean;
  readonly?: boolean;
  onPinPointerDown?: ComponentSvgProps["onPinPointerDown"];
}) {
  if (!selected || readonly || !isBendableComponent(comp.type)) return null;
  return (
    <g
      style={{ cursor: "grab" }}
      onPointerDown={(e) => {
        e.stopPropagation();
        onPinPointerDown?.(comp, pinKey, e);
      }}
    >
      <circle
        cx={att.x}
        cy={att.y}
        r={8.5}
        fill="rgba(14, 165, 233, 0.24)"
        stroke="#0284c7"
        strokeWidth={1.8}
      />
      <circle cx={att.x} cy={att.y} r={3} fill="#0284c7" />
    </g>
  );
}

function LedGraphic({ comp }: { comp: LedComponent }) {
  const { anode, cathode } = comp.pins;
  const mx = (anode.x + cathode.x) / 2;
  const my = (anode.y + cathode.y) / 2;
  const angle = (Math.atan2(cathode.y - anode.y, cathode.x - anode.x) * 180) / Math.PI;

  const palette = {
    red: { body: "#ef4444", rim: "#991b1b", glow: "#fecaca" },
    yellow: { body: "#eab308", rim: "#854d0e", glow: "#fef9c3" },
    green: { body: "#22c55e", rim: "#166534", glow: "#bbf7d0" },
  }[comp.props.color];

  return (
    <g>
      {/* Metallic leads: anode shows longer curved shoulder (+) vs shorter straight cathode (-) */}
      <path
        d={`M ${anode.x} ${anode.y} L ${anode.x} ${anode.y - 6} Q ${mx - 5} ${my - 14} ${mx - 3} ${my - 8}`}
        fill="none"
        stroke="#94a3b8"
        strokeWidth={2.4}
        strokeLinecap="round"
      />
      <path
        d={`M ${cathode.x} ${cathode.y} L ${mx + 3} ${my - 8}`}
        fill="none"
        stroke="#94a3b8"
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      {/* Pin tips */}
      <circle cx={anode.x} cy={anode.y} r={3.2} fill="#cbd5e1" stroke="#475569" strokeWidth={1} />
      <circle cx={cathode.x} cy={cathode.y} r={3.2} fill="#cbd5e1" stroke="#475569" strokeWidth={1} />

      {/* 5mm LED dome with flat cathode edge */}
      <g transform={`translate(${mx}, ${my - 12}) rotate(${angle})`}>
        <circle cx={0} cy={0} r={10.5} fill={palette.body} stroke={palette.rim} strokeWidth={1.6} />
        <line x1={8.5} y1={-6} x2={8.5} y2={6} stroke={palette.rim} strokeWidth={2.4} />
        <ellipse cx={-3.5} cy={-3.5} rx={3.6} ry={2.2} fill={palette.glow} opacity={0.85} />
      </g>

      {/* Clear polarity badges for parent & child */}
      <text
        x={anode.x - 1}
        y={anode.y + 13}
        textAnchor="middle"
        fontSize={9}
        fontWeight={800}
        fill="#dc2626"
        pointerEvents="none"
      >
        +长
      </text>
      <text
        x={cathode.x + 1}
        y={cathode.y + 13}
        textAnchor="middle"
        fontSize={9}
        fontWeight={800}
        fill="#334155"
        pointerEvents="none"
      >
        -短
      </text>
    </g>
  );
}

function ResistorGraphic({ comp }: { comp: ResistorComponent }) {
  const { a, b } = comp.pins;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  const bands = ohmsTo4BandColors(comp.props.ohms);
  const bodyW = Math.min(34, Math.max(22, dist * 0.56));

  return (
    <g>
      <line
        x1={a.x}
        y1={a.y}
        x2={b.x}
        y2={b.y}
        stroke="#94a3b8"
        strokeWidth={2.6}
        strokeLinecap="round"
      />
      <circle cx={a.x} cy={a.y} r={3.2} fill="#cbd5e1" stroke="#475569" strokeWidth={1} />
      <circle cx={b.x} cy={b.y} r={3.2} fill="#cbd5e1" stroke="#475569" strokeWidth={1} />

      <g transform={`translate(${mx}, ${my}) rotate(${angle})`}>
        <rect
          x={-bodyW / 2}
          y={-6.5}
          width={bodyW}
          height={13}
          rx={5.5}
          fill="#e7cfa1"
          stroke="#a16207"
          strokeWidth={1.3}
        />
        {/* 4 color rings */}
        {bands.map((band, idx) => {
          const offsetRatios = [-0.31, -0.11, 0.09, 0.32];
          const bx = bodyW * offsetRatios[idx]!;
          return (
            <rect
              key={idx}
              x={bx - 1.9}
              y={-6}
              width={3.8}
              height={12}
              fill={band.hex}
              rx={0.5}
            />
          );
        })}
      </g>

      <rect
        x={mx - 19}
        y={my - 21}
        width={38}
        height={13}
        rx={4}
        fill="rgba(255,255,255,0.9)"
        stroke="#cbd5e1"
        strokeWidth={0.8}
      />
      <text
        x={mx}
        y={my - 11.5}
        textAnchor="middle"
        fontSize={8.5}
        fontWeight={700}
        fill="#334155"
        pointerEvents="none"
      >
        {formatOhms(comp.props.ohms)}
      </text>
    </g>
  );
}

function ButtonGraphic({ comp }: { comp: ButtonComponent }) {
  const { a1, a2, b1, b2 } = comp.pins;
  const cx = (a1.x + a2.x + b1.x + b2.x) / 4;
  const cy = (a1.y + a2.y + b1.y + b2.y) / 4;

  return (
    <g>
      {/* Internal side-connectivity hint bars (a1-a2 & b1-b2) */}
      <line x1={a1.x} y1={a1.y} x2={a2.x} y2={a2.y} stroke="#94a3b8" strokeWidth={2.2} strokeDasharray="3 2" />
      <line x1={b1.x} y1={b1.y} x2={b2.x} y2={b2.y} stroke="#94a3b8" strokeWidth={2.2} strokeDasharray="3 2" />
      {[a1, a2, b1, b2].map((p, i) => (
        <g key={i}>
          <line x1={p.x} y1={p.y} x2={cx} y2={cy} stroke="#64748b" strokeWidth={2.2} />
          <circle cx={p.x} cy={p.y} r={3.6} fill="#cbd5e1" stroke="#334155" strokeWidth={1.1} />
        </g>
      ))}
      <rect
        x={cx - 21}
        y={cy - 21}
        width={42}
        height={42}
        rx={6}
        fill="#e2e8f0"
        stroke="#475569"
        strokeWidth={1.8}
      />
      <circle cx={cx - 14} cy={cy - 14} r={2.2} fill="#475569" />
      <circle cx={cx + 14} cy={cy - 14} r={2.2} fill="#475569" />
      <circle cx={cx - 14} cy={cy + 14} r={2.2} fill="#475569" />
      <circle cx={cx + 14} cy={cy + 14} r={2.2} fill="#475569" />
      <circle cx={cx} cy={cy} r={12.5} fill="#1e293b" stroke="#0f172a" strokeWidth={1.5} />
      <circle cx={cx - 2.5} cy={cy - 2.5} r={4} fill="#475569" opacity={0.6} />
    </g>
  );
}

function RgbLedGraphic({ comp }: { comp: RgbLedComponent }) {
  const pins = [comp.pins.p1, comp.pins.p2, comp.pins.p3, comp.pins.p4];
  const cx = pins.reduce((s, p) => s + p.x, 0) / 4;
  const cy = pins.reduce((s, p) => s + p.y, 0) / 4;
  const roleColors: Record<string, string> = {
    R: "#dc2626",
    G: "#16a34a",
    B: "#2563eb",
    GND: "#0f172a",
  };

  return (
    <g>
      {pins.map((p, idx) => {
        const role = comp.props.pinOrder[idx]!;
        const isCommon = role === "GND";
        return (
          <g key={idx}>
            <line
              x1={p.x}
              y1={p.y}
              x2={cx + (idx - 1.5) * 5}
              y2={cy - 12}
              stroke={isCommon ? "#475569" : "#94a3b8"}
              strokeWidth={isCommon ? 2.8 : 2}
            />
            <circle cx={p.x} cy={p.y} r={3.2} fill="#cbd5e1" stroke="#334155" strokeWidth={1} />
            <text
              x={p.x}
              y={p.y + 13}
              textAnchor="middle"
              fontSize={8.5}
              fontWeight={800}
              fill={roleColors[role]}
              pointerEvents="none"
            >
              {role === "GND" ? "-共" : role}
            </text>
          </g>
        );
      })}
      <g transform={`translate(${cx}, ${cy - 18})`}>
        <circle cx={0} cy={0} r={13} fill="#f1f5f9" stroke="#64748b" strokeWidth={1.6} />
        <circle cx={-4.5} cy={-2} r={4} fill="#ef4444" opacity={0.85} />
        <circle cx={4.5} cy={-2} r={4} fill="#22c55e" opacity={0.85} />
        <circle cx={0} cy={4.5} r={4} fill="#3b82f6" opacity={0.85} />
      </g>
    </g>
  );
}

function BuzzerGraphic({ comp }: { comp: BuzzerComponent }) {
  const { pos, neg } = comp.pins;
  const cx = (pos.x + neg.x) / 2;
  const cy = (pos.y + neg.y) / 2;

  return (
    <g>
      <line x1={pos.x} y1={pos.y} x2={cx} y2={cy} stroke="#94a3b8" strokeWidth={2.4} />
      <line x1={neg.x} y1={neg.y} x2={cx} y2={cy} stroke="#94a3b8" strokeWidth={2.4} />
      <circle cx={pos.x} cy={pos.y} r={3.4} fill="#cbd5e1" stroke="#334155" strokeWidth={1} />
      <circle cx={neg.x} cy={neg.y} r={3.4} fill="#cbd5e1" stroke="#334155" strokeWidth={1} />
      <circle cx={cx} cy={cy} r={17} fill="#1e293b" stroke="#0f172a" strokeWidth={1.8} />
      <circle cx={cx} cy={cy} r={5} fill="#475569" stroke="#94a3b8" strokeWidth={1} />
      <text
        x={pos.x + (cx - pos.x) * 0.35}
        y={pos.y + (cy - pos.y) * 0.35 - 5}
        textAnchor="middle"
        fontSize={12}
        fontWeight={800}
        fill="#f8fafc"
        pointerEvents="none"
      >
        +
      </text>
      <text x={pos.x} y={pos.y + 13} textAnchor="middle" fontSize={8.5} fontWeight={800} fill="#dc2626">
        +
      </text>
      <text x={neg.x} y={neg.y + 13} textAnchor="middle" fontSize={8.5} fontWeight={800} fill="#334155">
        -
      </text>
    </g>
  );
}

function PhotodiodeGraphic({ comp }: { comp: PhotodiodeComponent }) {
  const { anode, cathode } = comp.pins;
  const mx = (anode.x + cathode.x) / 2;
  const my = (anode.y + cathode.y) / 2;

  return (
    <g>
      <line x1={anode.x} y1={anode.y} x2={mx - 3} y2={my - 10} stroke="#94a3b8" strokeWidth={2.4} />
      <line x1={cathode.x} y1={cathode.y} x2={mx + 3} y2={my - 10} stroke="#94a3b8" strokeWidth={2.2} />
      <circle cx={anode.x} cy={anode.y} r={3.2} fill="#cbd5e1" stroke="#334155" strokeWidth={1} />
      <circle cx={cathode.x} cy={cathode.y} r={3.2} fill="#cbd5e1" stroke="#334155" strokeWidth={1} />
      <circle cx={mx} cy={my - 13} r={9.5} fill="#e0f2fe" stroke="#0284c7" strokeWidth={1.6} />
      <rect x={mx - 4.5} y={my - 16} width={9} height={6} rx={1.5} fill="#1e293b" />
      <text x={anode.x} y={anode.y + 13} textAnchor="middle" fontSize={8.5} fontWeight={800} fill="#dc2626">
        +长
      </text>
      <text x={cathode.x} y={cathode.y + 13} textAnchor="middle" fontSize={8.5} fontWeight={800} fill="#334155">
        -短
      </text>
    </g>
  );
}

function Lm35Graphic({ comp }: { comp: Lm35Component }) {
  const { left, mid, right } = comp.pins;
  const cx = mid.x;
  const cy = mid.y;
  const resolved = getLm35ElectricalPins(comp);
  const isFront = comp.props.facing === "front";

  return (
    <g>
      {[left, mid, right].map((p, i) => (
        <g key={i}>
          <line x1={p.x} y1={p.y} x2={cx + (i - 1) * 7} y2={cy - 14} stroke="#94a3b8" strokeWidth={2.2} />
          <circle cx={p.x} cy={p.y} r={3.2} fill="#cbd5e1" stroke="#334155" strokeWidth={1} />
        </g>
      ))}
      {/* TO-92 D-shape housing clearly differentiating flat printed front vs curved back */}
      <g transform={`translate(${cx}, ${cy - 20})`}>
        {isFront ? (
          <path
            d="M -16 6 L 16 6 L 16 -2 A 16 12 0 0 0 -16 -2 Z"
            fill="#1e293b"
            stroke="#0f172a"
            strokeWidth={1.6}
          />
        ) : (
          <path
            d="M -16 -6 L 16 -6 L 16 2 A 16 12 0 0 1 -16 2 Z"
            fill="#334155"
            stroke="#0f172a"
            strokeWidth={1.6}
          />
        )}
        <text
          x={0}
          y={isFront ? 2 : 0}
          textAnchor="middle"
          fontSize={8}
          fontWeight={700}
          fill={isFront ? "#f8fafc" : "#94a3b8"}
          pointerEvents="none"
        >
          {isFront ? "LM35" : "背面"}
        </text>
      </g>
      <text x={resolved.vcc.x} y={resolved.vcc.y + 13} textAnchor="middle" fontSize={8} fontWeight={700} fill="#dc2626">
        5V
      </text>
      <text x={resolved.vout.x} y={resolved.vout.y + 13} textAnchor="middle" fontSize={8} fontWeight={700} fill="#2563eb">
        OUT
      </text>
      <text x={resolved.gnd.x} y={resolved.gnd.y + 13} textAnchor="middle" fontSize={8} fontWeight={700} fill="#334155">
        GND
      </text>
    </g>
  );
}

function PotentiometerGraphic({ comp }: { comp: PotentiometerComponent }) {
  const { left, wiper, right } = comp.pins;
  const cx = wiper.x;
  const cy = wiper.y;

  return (
    <g>
      {[left, wiper, right].map((p, i) => (
        <g key={i}>
          <line x1={p.x} y1={p.y} x2={p.x} y2={cy - 14} stroke="#94a3b8" strokeWidth={2.4} />
          <circle cx={p.x} cy={p.y} r={3.2} fill="#cbd5e1" stroke="#334155" strokeWidth={1} />
        </g>
      ))}
      <rect
        x={cx - 24}
        y={cy - 44}
        width={48}
        height={32}
        rx={6}
        fill="#2563eb"
        stroke="#1e3a8a"
        strokeWidth={1.6}
      />
      <circle cx={cx} cy={cy - 28} r={11} fill="#e2e8f0" stroke="#475569" strokeWidth={1.5} />
      <line x1={cx} y1={cy - 28} x2={cx + 6} y2={cy - 35} stroke="#1e293b" strokeWidth={2.4} strokeLinecap="round" />
      {!comp.label && (
        <text x={cx} y={cy - 49} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="#1e40af">
          {formatOhms(comp.props.ohms)} 电位器
        </text>
      )}
    </g>
  );
}

function ServoGraphic({
  comp,
  readonly,
  onTerminalPointerDown,
}: {
  comp: ServoComponent;
  readonly?: boolean;
  onTerminalPointerDown?: ComponentSvgProps["onTerminalPointerDown"];
}) {
  const { x, y, terminals, props } = comp;
  const terminalList: { key: "gnd" | "vcc" | "signal"; color: string; shortLabel: string }[] = [
    { key: "gnd", color: WIRE_COLOR_MAP[props.wireColors.gnd].stroke, shortLabel: "地" },
    { key: "vcc", color: WIRE_COLOR_MAP[props.wireColors.vcc].stroke, shortLabel: "5V+" },
    { key: "signal", color: WIRE_COLOR_MAP[props.wireColors.signal].stroke, shortLabel: "信号" },
  ];

  return (
    <g>
      {/* 3-wire colored pigtail ribbon from servo body to 3-pin connector */}
      {terminalList.map((t) => {
        const spec = terminals[t.key];
        return (
          <path
            key={`pig-${t.key}`}
            d={`M ${x + 56} ${spec.y} C ${x + 32} ${spec.y} ${x + 26} ${spec.y} ${spec.x} ${spec.y}`}
            fill="none"
            stroke={t.color}
            strokeWidth={4}
            strokeLinecap="round"
          />
        );
      })}

      {/* 3-pin connector housing */}
      <rect x={x - 10} y={y + 8} width={22} height={68} rx={4} fill="#1e293b" stroke="#0f172a" strokeWidth={1.4} />

      {/* Translucent blue 9G SG90 body */}
      <rect x={x + 48} y={y + 6} width={116} height={74} rx={8} fill="#2563eb" fillOpacity={0.88} stroke="#1e3a8a" strokeWidth={1.8} />
      <rect x={x + 40} y={y + 24} width={132} height={10} rx={2} fill="#1d4ed8" stroke="#1e3a8a" strokeWidth={1.2} />
      {/* White servo horn */}
      <circle cx={x + 126} cy={y + 44} r={16} fill="#f8fafc" stroke="#64748b" strokeWidth={1.4} />
      <rect x={x + 122} y={y + 12} width={8} height={34} rx={4} fill="#f8fafc" stroke="#64748b" strokeWidth={1.2} />
      <circle cx={x + 126} cy={y + 44} r={4} fill="#94a3b8" />

      <text x={x + 84} y={y + 46} textAnchor="middle" fontSize={11} fontWeight={800} fill="#ffffff">
        9G 舵机
      </text>
      <text x={x + 84} y={y + 62} textAnchor="middle" fontSize={8.5} fill="#dbeafe">
        180° 微型
      </text>

      {/* Interactive magnetic terminal sockets */}
      {terminalList.map((t) => {
        const spec = terminals[t.key];
        return (
          <g
            key={t.key}
            style={{ cursor: readonly ? "default" : "crosshair" }}
            onPointerDown={
              readonly
                ? undefined
                : (e) => {
                    e.stopPropagation();
                    onTerminalPointerDown?.(comp.id, t.key, e);
                  }
            }
          >
            <circle cx={spec.x} cy={spec.y} r={11} fill="transparent" />
            <circle cx={spec.x} cy={spec.y} r={6} fill="#0f172a" stroke={t.color} strokeWidth={2.5} />
            <circle cx={spec.x} cy={spec.y} r={2.2} fill="#fbbf24" />
            <text
              x={spec.x - 14}
              y={spec.y + 3.5}
              textAnchor="end"
              fontSize={9}
              fontWeight={700}
              fill="#334155"
              pointerEvents="none"
            >
              {t.shortLabel}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function PowerSupplyGraphic({
  comp,
  readonly,
  onTerminalPointerDown,
}: {
  comp: PowerSupplyComponent;
  readonly?: boolean;
  onTerminalPointerDown?: ComponentSvgProps["onTerminalPointerDown"];
}) {
  const { x, y, terminals, props } = comp;
  const isRegulated = props.supplyType === "regulated-5v";

  return (
    <g>
      <rect
        x={x + 14}
        y={y}
        width={156}
        height={84}
        rx={9}
        fill={isRegulated ? "#0f172a" : "#451a03"}
        stroke={isRegulated ? "#10b981" : "#f59e0b"}
        strokeWidth={2}
      />
      <rect
        x={x + 24}
        y={y + 10}
        width={136}
        height={22}
        rx={4}
        fill={isRegulated ? "#064e3b" : "#78350f"}
      />
      <text
        x={x + 92}
        y={y + 25}
        textAnchor="middle"
        fontSize={10.5}
        fontWeight={800}
        fill={isRegulated ? "#6ee7b7" : "#fde68a"}
      >
        {props.voltageLabel || supplyTypeLabel(props.supplyType)}
      </text>
      <text
        x={x + 92}
        y={y + 50}
        textAnchor="middle"
        fontSize={9.5}
        fontWeight={600}
        fill="#e2e8f0"
      >
        {supplyTypeLabel(props.supplyType)}
      </text>
      <text
        x={x + 92}
        y={y + 68}
        textAnchor="middle"
        fontSize={8.5}
        fill="#94a3b8"
      >
        端子支持接多根线（可共地）
      </text>

      {/* Multi-wire + and - binding post terminals */}
      {(
        [
          { key: "pos", spec: terminals.pos, fill: "#dc2626", sym: "+" },
          { key: "neg", spec: terminals.neg, fill: "#1f2937", sym: "-" },
        ] as const
      ).map((t) => (
        <g
          key={t.key}
          style={{ cursor: readonly ? "default" : "crosshair" }}
          onPointerDown={
            readonly
              ? undefined
              : (e) => {
                  e.stopPropagation();
                  onTerminalPointerDown?.(comp.id, t.key, e);
                }
          }
        >
          <line x1={t.spec.x} y1={t.spec.y} x2={x + 16} y2={t.spec.y} stroke={t.fill} strokeWidth={4} />
          <circle cx={t.spec.x} cy={t.spec.y} r={12} fill="transparent" />
          <circle cx={t.spec.x} cy={t.spec.y} r={8.5} fill={t.fill} stroke="#f8fafc" strokeWidth={1.8} />
          <text
            x={t.spec.x}
            y={t.spec.y + 3.5}
            textAnchor="middle"
            fontSize={11}
            fontWeight={800}
            fill="#ffffff"
            pointerEvents="none"
          >
            {t.sym}
          </text>
        </g>
      ))}
    </g>
  );
}

function renderComponentBody(
  comp: ComponentInstance,
  readonly?: boolean,
  onTerminalPointerDown?: ComponentSvgProps["onTerminalPointerDown"],
) {
  switch (comp.type) {
    case "led":
      return <LedGraphic comp={comp} />;
    case "resistor":
      return <ResistorGraphic comp={comp} />;
    case "button":
      return <ButtonGraphic comp={comp} />;
    case "rgb-led":
      return <RgbLedGraphic comp={comp} />;
    case "buzzer":
      return <BuzzerGraphic comp={comp} />;
    case "photodiode":
      return <PhotodiodeGraphic comp={comp} />;
    case "lm35":
      return <Lm35Graphic comp={comp} />;
    case "potentiometer":
      return <PotentiometerGraphic comp={comp} />;
    case "servo":
      return (
        <ServoGraphic
          comp={comp}
          readonly={readonly}
          onTerminalPointerDown={onTerminalPointerDown}
        />
      );
    case "power-supply":
      return (
        <PowerSupplyGraphic
          comp={comp}
          readonly={readonly}
          onTerminalPointerDown={onTerminalPointerDown}
        />
      );
  }
}

export function ComponentSvg({
  component,
  selected,
  issueHighlighted,
  ghost = false,
  readonly = false,
  onBodyPointerDown,
  onPinPointerDown,
  onTerminalPointerDown,
}: ComponentSvgProps) {
  const pins = getComponentPinsEntries(component);

  // Bounding highlight for selected or check-focused components
  let minX = component.x - 16;
  let maxX = component.x + 16;
  let minY = component.y - 16;
  let maxY = component.y + 16;

  if (component.type === "servo" || component.type === "power-supply") {
    minX = component.x - 16;
    maxX = component.x + 178;
    minY = component.y - 8;
    maxY = component.y + 90;
  } else if (pins.length > 0) {
    minX = Math.min(...pins.map(([, p]) => p.x)) - 16;
    maxX = Math.max(...pins.map(([, p]) => p.x)) + 16;
    minY = Math.min(...pins.map(([, p]) => p.y)) - 28;
    maxY = Math.max(...pins.map(([, p]) => p.y)) + 18;
  }

  return (
    <g
      opacity={ghost ? 0.36 : 1}
      style={{ cursor: readonly ? "default" : "move" }}
      pointerEvents={ghost ? "none" : "auto"}
      onPointerDown={
        readonly || ghost ? undefined : (e) => onBodyPointerDown?.(component, e)
      }
    >
      {(selected || issueHighlighted) && !ghost && (
        <rect
          x={minX}
          y={minY}
          width={maxX - minX}
          height={maxY - minY}
          rx={8}
          fill={
            issueHighlighted
              ? "rgba(239, 68, 68, 0.12)"
              : "rgba(14, 165, 233, 0.12)"
          }
          stroke={issueHighlighted ? "#ef4444" : "#0284c7"}
          strokeWidth={2}
          strokeDasharray={issueHighlighted ? "5 3" : undefined}
        />
      )}

      {renderComponentBody(component, readonly, onTerminalPointerDown)}

      {/* Optional custom component label */}
      {component.label &&
        !ghost &&
        !(component.type === "servo" && component.label === "9G 舵机") && (
        <text
          x={(minX + maxX) / 2}
          y={
            component.type === "potentiometer"
              ? component.y - 49
              : minY - 5
          }
          textAnchor="middle"
          fontSize={9.5}
          fontWeight={700}
          fill="#0f172a"
          pointerEvents="none"
        >
          {component.label}
        </text>
      )}

      {/* Unconnected floating pin badges */}
      {!ghost &&
        pins.map(([pinKey, att]) =>
          att.nodeId === null ? (
            <UnconnectedMarker key={`unconn-${pinKey}`} x={att.x} y={att.y} />
          ) : null,
        )}

      {/* Interactive bendable pin handles when selected */}
      {!ghost &&
        pins.map(([pinKey, att]) => (
          <BendPinHandle
            key={`bend-${pinKey}`}
            pinKey={pinKey}
            att={att}
            comp={component}
            selected={selected}
            readonly={readonly}
            onPinPointerDown={onPinPointerDown}
          />
        ))}
    </g>
  );
}
