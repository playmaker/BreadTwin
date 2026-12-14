import type { ComponentType } from "../../domain/types";

export function ComponentThumbnail({ type }: { type: ComponentType }) {
  return (
    <svg
      className="bt-kit-thumb"
      viewBox="0 0 64 42"
      width={60}
      height={40}
      aria-hidden="true"
    >
      {type === "led" && (
        <g>
          <path d="M 24 38 L 24 22" stroke="#94a3b8" strokeWidth={2.4} strokeLinecap="round" />
          <path d="M 40 34 L 40 22" stroke="#94a3b8" strokeWidth={2.2} strokeLinecap="round" />
          <circle cx={32} cy={15} r={10.5} fill="#ef4444" stroke="#991b1b" strokeWidth={1.6} />
          <line x1={40} y1={9.5} x2={40} y2={20.5} stroke="#991b1b" strokeWidth={2.2} />
          <ellipse cx={28.5} cy={11.5} rx={3.5} ry={2.1} fill="#fecaca" opacity={0.88} />
          <text x={15} y={37} fontSize={9} fontWeight={800} fill="#dc2626">+</text>
          <text x={45} y={35} fontSize={9} fontWeight={800} fill="#475569">-</text>
        </g>
      )}

      {type === "resistor" && (
        <g>
          <line x1={6} y1={21} x2={58} y2={21} stroke="#94a3b8" strokeWidth={2.8} strokeLinecap="round" />
          <rect x={16} y={13} width={32} height={16} rx={6} fill="#e7cfa1" stroke="#a16207" strokeWidth={1.4} />
          <rect x={21} y={13.5} width={3.6} height={15} fill="#dc2626" rx={0.5} />
          <rect x={27.5} y={13.5} width={3.6} height={15} fill="#dc2626" rx={0.5} />
          <rect x={34} y={13.5} width={3.6} height={15} fill="#92400e" rx={0.5} />
          <rect x={41} y={13.5} width={3.6} height={15} fill="#eab308" rx={0.5} />
        </g>
      )}

      {type === "button" && (
        <g>
          <line x1={16} y1={10} x2={22} y2={14} stroke="#64748b" strokeWidth={2.4} strokeLinecap="round" />
          <line x1={48} y1={10} x2={42} y2={14} stroke="#64748b" strokeWidth={2.4} strokeLinecap="round" />
          <line x1={16} y1={32} x2={22} y2={28} stroke="#64748b" strokeWidth={2.4} strokeLinecap="round" />
          <line x1={48} y1={32} x2={42} y2={28} stroke="#64748b" strokeWidth={2.4} strokeLinecap="round" />
          <rect x={19} y={8} width={26} height={26} rx={4} fill="#e2e8f0" stroke="#475569" strokeWidth={1.6} />
          <circle cx={23.5} cy={12.5} r={1.6} fill="#475569" />
          <circle cx={40.5} cy={12.5} r={1.6} fill="#475569" />
          <circle cx={23.5} cy={29.5} r={1.6} fill="#475569" />
          <circle cx={40.5} cy={29.5} r={1.6} fill="#475569" />
          <circle cx={32} cy={21} r={8.5} fill="#1e293b" stroke="#0f172a" strokeWidth={1.3} />
          <circle cx={30} cy={19} r={2.5} fill="#475569" opacity={0.7} />
        </g>
      )}

      {type === "rgb-led" && (
        <g>
          <line x1={21} y1={22} x2={21} y2={35} stroke="#94a3b8" strokeWidth={2} strokeLinecap="round" />
          <line x1={28} y1={22} x2={28} y2={39} stroke="#475569" strokeWidth={2.5} strokeLinecap="round" />
          <line x1={35} y1={22} x2={35} y2={35} stroke="#94a3b8" strokeWidth={2} strokeLinecap="round" />
          <line x1={42} y1={22} x2={42} y2={35} stroke="#94a3b8" strokeWidth={2} strokeLinecap="round" />
          <circle cx={31.5} cy={14} r={11} fill="#f1f5f9" stroke="#64748b" strokeWidth={1.5} />
          <circle cx={27.5} cy={12.5} r={3.6} fill="#ef4444" opacity={0.88} />
          <circle cx={35.5} cy={12.5} r={3.6} fill="#22c55e" opacity={0.88} />
          <circle cx={31.5} cy={17.5} r={3.6} fill="#3b82f6" opacity={0.88} />
        </g>
      )}

      {type === "buzzer" && (
        <g>
          <line x1={22} y1={34} x2={22} y2={39} stroke="#94a3b8" strokeWidth={2.4} strokeLinecap="round" />
          <line x1={42} y1={34} x2={42} y2={39} stroke="#94a3b8" strokeWidth={2.4} strokeLinecap="round" />
          <circle cx={32} cy={20} r={15} fill="#1e293b" stroke="#0f172a" strokeWidth={1.6} />
          <circle cx={32} cy={20} r={4.5} fill="#475569" stroke="#94a3b8" strokeWidth={1} />
          <text x={22} y={17} fontSize={10} fontWeight={800} fill="#ffffff">+</text>
        </g>
      )}

      {type === "photodiode" && (
        <g>
          <line x1={25} y1={23} x2={25} y2={38} stroke="#94a3b8" strokeWidth={2.3} strokeLinecap="round" />
          <line x1={39} y1={23} x2={39} y2={34} stroke="#94a3b8" strokeWidth={2.1} strokeLinecap="round" />
          <circle cx={32} cy={15} r={10} fill="#e0f2fe" stroke="#0284c7" strokeWidth={1.6} />
          <rect x={27} y={12} width={10} height={6} rx={1.5} fill="#1e293b" />
          <path d="M 10 9 L 17 14 M 12 4 L 19 9" stroke="#f59e0b" strokeWidth={1.6} strokeLinecap="round" />
          <text x={16} y={37} fontSize={8.5} fontWeight={800} fill="#dc2626">+</text>
          <text x={44} y={35} fontSize={8.5} fontWeight={800} fill="#475569">-</text>
        </g>
      )}

      {type === "lm35" && (
        <g>
          <line x1={22} y1={22} x2={22} y2={38} stroke="#94a3b8" strokeWidth={2.2} strokeLinecap="round" />
          <line x1={32} y1={22} x2={32} y2={38} stroke="#94a3b8" strokeWidth={2.2} strokeLinecap="round" />
          <line x1={42} y1={22} x2={42} y2={38} stroke="#94a3b8" strokeWidth={2.2} strokeLinecap="round" />
          <path d="M 17 24 L 47 24 L 47 16 A 15 11 0 0 0 17 16 Z" fill="#1e293b" stroke="#0f172a" strokeWidth={1.5} />
          <text x={32} y={20} textAnchor="middle" fontSize={7.5} fontWeight={800} fill="#f8fafc">
            LM35
          </text>
        </g>
      )}

      {type === "potentiometer" && (
        <g>
          <line x1={21} y1={28} x2={21} y2={39} stroke="#94a3b8" strokeWidth={2.3} strokeLinecap="round" />
          <line x1={32} y1={28} x2={32} y2={39} stroke="#94a3b8" strokeWidth={2.3} strokeLinecap="round" />
          <line x1={43} y1={28} x2={43} y2={39} stroke="#94a3b8" strokeWidth={2.3} strokeLinecap="round" />
          <rect x={15} y={6} width={34} height={23} rx={4} fill="#2563eb" stroke="#1e3a8a" strokeWidth={1.5} />
          <circle cx={32} cy={17.5} r={8} fill="#e2e8f0" stroke="#475569" strokeWidth={1.4} />
          <line x1={32} y1={17.5} x2={36.5} y2={12.5} stroke="#1e293b" strokeWidth={2.2} strokeLinecap="round" />
        </g>
      )}

      {type === "servo" && (
        <g>
          <path d="M 6 14 L 22 14" stroke="#78350f" strokeWidth={2.6} strokeLinecap="round" />
          <path d="M 6 21 L 22 21" stroke="#dc2626" strokeWidth={2.6} strokeLinecap="round" />
          <path d="M 6 28 L 22 28" stroke="#ea580c" strokeWidth={2.6} strokeLinecap="round" />
          <rect x={21} y={9} width={35} height={24} rx={4} fill="#2563eb" stroke="#1e3a8a" strokeWidth={1.4} />
          <rect x={18} y={16} width={41} height={5} rx={1.5} fill="#1d4ed8" />
          <circle cx={45} cy={21} r={7.5} fill="#f8fafc" stroke="#64748b" strokeWidth={1.2} />
          <rect x={43} y={6} width={4} height={15} rx={2} fill="#f8fafc" stroke="#64748b" strokeWidth={1.1} />
        </g>
      )}

      {type === "power-supply" && (
        <g>
          <line x1={10} y1={14} x2={20} y2={14} stroke="#dc2626" strokeWidth={2.8} />
          <line x1={10} y1={28} x2={20} y2={28} stroke="#1f2937" strokeWidth={2.8} />
          <rect x={19} y={7} width={39} height={28} rx={5} fill="#0f172a" stroke="#10b981" strokeWidth={1.6} />
          <rect x={24} y={11} width={29} height={10} rx={2} fill="#064e3b" />
          <text x={38.5} y={19} textAnchor="middle" fontSize={7.5} fontWeight={800} fill="#6ee7b7">
            5V 稳压
          </text>
          <circle cx={10} cy={14} r={4.5} fill="#dc2626" stroke="#ffffff" strokeWidth={1.2} />
          <circle cx={10} cy={28} r={4.5} fill="#1f2937" stroke="#ffffff" strokeWidth={1.2} />
          <text x={10} y={16.5} textAnchor="middle" fontSize={7.5} fontWeight={800} fill="#ffffff">+</text>
          <text x={10} y={30.5} textAnchor="middle" fontSize={8} fontWeight={800} fill="#ffffff">-</text>
        </g>
      )}
    </svg>
  );
}
