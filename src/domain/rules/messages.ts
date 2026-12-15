export function formatOhms(ohms: number): string {
  if (ohms >= 1000 && ohms % 1000 === 0) return `${ohms / 1000}kΩ`;
  if (ohms >= 1000) return `${Number((ohms / 1000).toFixed(2))}kΩ`;
  return `${ohms}Ω`;
}

export function supplyTypeLabel(
  supplyType: "regulated-5v" | "battery-6xaa" | "battery-9v" | "other",
): string {
  switch (supplyType) {
    case "regulated-5v": return "独立稳压约 5V 电源";
    case "battery-6xaa": return "6xAA 电池盒";
    case "battery-9v": return "9V 方块电池";
    case "other": return "其他非稳压电源";
  }
}
