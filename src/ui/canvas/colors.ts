import type { WireColor } from "../../domain/types";

export interface WireColorMeta {
  id: WireColor;
  label: string;
  stroke: string;
  highlight: string;
  conventionHint?: string;
}

export const WIRE_COLOR_LIST: readonly WireColorMeta[] = [
  { id: "red", label: "红", stroke: "#dc2626", highlight: "#fca5a5", conventionHint: "电源 5V / +" },
  { id: "black", label: "黑", stroke: "#1f2937", highlight: "#6b7280", conventionHint: "地线 GND / -" },
  { id: "green", label: "绿", stroke: "#16a34a", highlight: "#86efac", conventionHint: "数字脚 D0-D13" },
  { id: "blue", label: "蓝", stroke: "#2563eb", highlight: "#93c5fd", conventionHint: "模拟脚 A0-A5" },
  { id: "yellow", label: "黄", stroke: "#eab308", highlight: "#fef08a", conventionHint: "信号 / 通用" },
  { id: "orange", label: "橙", stroke: "#ea580c", highlight: "#fdba74", conventionHint: "舵机信号" },
  { id: "brown", label: "棕", stroke: "#78350f", highlight: "#b45309", conventionHint: "舵机地线" },
  { id: "white", label: "白", stroke: "#f8fafc", highlight: "#ffffff", conventionHint: "通用" },
];

export const WIRE_COLOR_MAP: Readonly<Record<WireColor, WireColorMeta>> =
  Object.fromEntries(
    WIRE_COLOR_LIST.map((item) => [item.id, item]),
  ) as Record<WireColor, WireColorMeta>;

export const NET_PALETTE = [
  "#0284c7",
  "#d97706",
  "#7c3aed",
  "#059669",
  "#db2777",
  "#ea580c",
  "#0d9488",
  "#4f46e5",
  "#b91c1c",
  "#65a30d",
] as const;

export function colorForNetIndex(index: number): string {
  return NET_PALETTE[index % NET_PALETTE.length]!;
}
