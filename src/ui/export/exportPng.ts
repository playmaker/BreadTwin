import { serializeProject } from "../../domain/schema/projectSchema";
import type { BoardProfile, CheckReport, CircuitDocument } from "../../domain/types";

export function downloadProjectJson(
  doc: CircuitDocument,
  filename = "breadtwin-电路工程.breadtwin.json",
): void {
  const json = serializeProject(doc);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  triggerDownload(blob, filename);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function severityZh(sev: CheckReport["issues"][number]["severity"]): {
  label: string;
  color: string;
} {
  switch (sev) {
    case "error":
      return { label: "错误", color: "#dc2626" };
    case "warning":
      return { label: "提醒", color: "#d97706" };
    case "info":
      return { label: "信息", color: "#2563eb" };
    case "pass":
      return { label: "通过", color: "#059669" };
  }
}

export async function exportCanvasToPng(options: {
  svgElement: SVGSVGElement;
  board: BoardProfile;
  title: string;
  report?: CheckReport;
  includeReport: boolean;
  filename?: string;
}): Promise<void> {
  const { svgElement, board, title, report, includeReport } = options;
  const scale = 2;
  const boardW = board.viewport.width;
  const boardH = board.viewport.height;

  // Clone SVG and force full crisp viewBox covering the whole board
  const cloned = svgElement.cloneNode(true) as SVGSVGElement;
  cloned.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  cloned.setAttribute("width", String(boardW));
  cloned.setAttribute("height", String(boardH));
  cloned.setAttribute("viewBox", `0 0 ${boardW} ${boardH}`);
  cloned.style.fontFamily =
    '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

  const svgXml = new XMLSerializer().serializeToString(cloned);
  const svgBlob = new Blob([svgXml], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("无法将画布转换为图片"));
      image.src = svgUrl;
    });

    const headerH = 54;
    const issues = includeReport && report ? report.issues : [];
    const reportH = includeReport && report ? 88 + issues.length * 36 : 0;
    const totalH = headerH + boardH + reportH;

    const canvas = document.createElement("canvas");
    canvas.width = boardW * scale;
    canvas.height = totalH * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("浏览器不支持 2D Canvas 导出");

    ctx.scale(scale, scale);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, boardW, totalH);

    // Header bar
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, boardW, headerH);
    ctx.fillStyle = "#ffffff";
    ctx.font =
      'bold 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(`BreadTwin 面包板孪生台  |  ${title}`, 20, 33);
    ctx.fillStyle = "#94a3b8";
    ctx.font =
      '12px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(board.name, boardW - 340, 33);

    // Draw crisp board SVG
    ctx.drawImage(img, 0, headerH, boardW, boardH);

    // Optional check results footer
    if (includeReport && report) {
      const y0 = headerH + boardH;
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(0, y0, boardW, reportH);
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y0);
      ctx.lineTo(boardW, y0);
      ctx.stroke();

      ctx.fillStyle = "#0f172a";
      ctx.font =
        'bold 15px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      const summary = `接线检查结果：错误 ${report.counts.error} 条 · 提醒 ${report.counts.warning} 条 · 信息 ${report.counts.info} 条`;
      ctx.fillText(summary, 20, y0 + 28);

      ctx.fillStyle = report.counts.error === 0 ? "#047857" : "#b91c1c";
      ctx.font =
        '12px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillText(
        report.counts.error === 0
          ? "没有发现接线错误。软件检查不能代替通电前的人工核对，接线前请先拔掉 USB。"
          : "存在接线错误，通电前请先逐项核对并修正，接线前请先拔掉 USB。",
        20,
        y0 + 52,
      );

      issues.forEach((issue, idx) => {
        const rowY = y0 + 80 + idx * 36;
        const sev = severityZh(issue.severity);
        ctx.fillStyle = sev.color;
        ctx.font =
          'bold 12px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        ctx.fillText(`[${sev.label} ${issue.ruleId}]`, 20, rowY);

        ctx.fillStyle = "#1e293b";
        ctx.font =
          '12px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        const line = issue.message.slice(0, 74);
        ctx.fillText(line, 118, rowY);
      });
    }

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("生成 PNG 失败"));
      }, "image/png");
    });

    triggerDownload(pngBlob, options.filename ?? `BreadTwin-${title}.png`);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
