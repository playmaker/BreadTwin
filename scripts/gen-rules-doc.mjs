// Regenerates docs/RULES.md from the rule catalogs and test-circuit expectations.
// Run: node scripts/gen-rules-doc.mjs   (or `make docs`)
import { createServer } from "vite";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const server = await createServer({ root, server: { middlewareMode: true }, appType: "custom", logLevel: "error" });

try {
  const { BOARD_PLUGINS, listTestCircuits } = await server.ssrLoadModule("/src/domain/plugins/registry.ts");
  const core = await server.ssrLoadModule("/src/domain/rules/coreRuleText.ts");

  const coreIds = Object.keys(core.CORE_RULE_TEXT);
  const DIR_BY_ID = { "dfr0100-uno-shield": "uno-shield-mini", "microbit-v2-mbt0009": "microbit-v2-mbt0009" };
  const plugins = BOARD_PLUGINS.map((p) => ({
    dir: DIR_BY_ID[p.profile.id] ?? p.profile.id,
    id: p.profile.id,
    shortName: p.profile.shortName,
    logic: p.profile.powerNames.logic,
    aux: p.profile.powerNames.aux,
    gnd: p.profile.powerNames.gnd,
    catalog: p.ruleCatalog ?? {},
    boardRuleIds: (p.boardRules ?? []).length,
    tests: (p.testCircuits ?? []),
  }));

  const allTests = listTestCircuits();
  const proveMap = new Map();
  for (const tc of allTests) {
    for (const e of tc.expected) {
      if (e.severity === "pass" && e.ruleId === "S12") continue;
      const list = proveMap.get(e.ruleId) ?? [];
      list.push(tc.id);
      proveMap.set(e.ruleId, list);
    }
  }

  const sevZh = { error: "错误", warning: "提醒", info: "信息", pass: "通过" };
  const rows = [];
  const seen = new Set();

  const push = (id, owner, sev, title, suggestion, note) => {
    if (seen.has(id + owner)) return;
    seen.add(id + owner);
    const row = { id, owner, sev, title, suggestion, note, tests: proveMap.get(id) ?? [], owners: new Set([owner]) };
    rows.push(row);
    return row;
  };

  // Rules the core engine emits (any `add("<ID>"` call in checkCircuit.ts).
  const coreSrc = (await import("node:fs")).readFileSync(join(root, "src/domain/rules/checkCircuit.ts"), "utf8");
  const coreEmits = new Set([...coreSrc.matchAll(/(?:add|c\.add)\(\s*"([A-Z][0-9]{2})"/g)].map((m) => m[1]));

  for (const id of coreIds) {
    const t = core.CORE_RULE_TEXT[id];
    const entry = typeof t === "function" ? t({ controller: "主控板", shield: "扩展板", logic: "主电源", aux: "", gnd: "GND", pin: (x) => x, controllerGnd: "主控板 GND", shieldGnd: "扩展板 GND" }) : t;
    push(id, "核心", entry.severity, entry.title, entry.suggestion ?? "", "");
  }
  for (const p of plugins) {
    for (const [id, entry] of Object.entries(p.catalog)) {
      const existing = rows.find((r) => r.id === id);
      if (existing) {
        // Same rule id already listed (core emits it). Record the per-board wording as a note.
        existing.note = `${existing.note ? existing.note + "；" : ""}${p.shortName}：${entry.title}`;
        existing.owners.add(p.shortName);
        continue;
      }
      const row = push(id, p.shortName, entry.severity, entry.title, entry.suggestion ?? "", "");
      row.owners.add(p.shortName);
    }
  }

  const order = { error: 0, warning: 1, info: 2, pass: 3 };
  rows.sort((a, b) => a.id.localeCompare(b.id) || order[a.sev] - order[b.sev]);

  const esc = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");
  const out = [];
  out.push("# 规则参考（RULES.md）");
  out.push("");
  out.push("本文件由 `node scripts/gen-rules-doc.mjs` 从源码生成，不要手改。它列出每条检查规则的归属层、严重程度、触发后的标题与建议，以及证明该规则的测试电路。改规则请改源码后重新生成。");
  out.push("");
  out.push("## 规则归属");
  out.push("");
  out.push("| 层 | 位置 | 说明 |");
  out.push("| --- | --- | --- |");
  out.push("| 核心 | `src/domain/rules/checkCircuit.ts` + `coreRuleText.ts` | 板卡无关。只认电源角色（`logic` / `aux` / `gnd`）与信号类型，不认电压数字。 |");
  for (const p of plugins) {
    out.push(`| ${p.shortName} | \`src/domain/plugins/${p.dir}/rules.ts\` | 板专属规则与文案覆盖。主电源 ${p.logic}${p.aux ? `，辅助电源 ${p.aux}` : ""}，地 ${p.gnd}。 |`);
  }
  out.push("");
  out.push("严重程度：**错误**（不能工作或会损坏，红色）、**提醒**（可能能工作但不稳妥，黄色）、**信息**（提示，蓝色）、**通过**（明确通过，绿色）。");
  out.push("");
  out.push("## 全部规则");
  out.push("");
  out.push("| 编号 | 归属 | 级别 | 标题 | 建议 | 证明电路 |");
  out.push("| --- | --- | --- | --- | --- | --- |");
  for (const r of rows) {
    const owner = coreEmits.has(r.id) ? `核心（触发）；文案：${[...r.owners].join(" / ")}` : [...r.owners].join(" / ");
    out.push(`| ${r.id} | ${esc(owner)} | ${sevZh[r.sev] ?? r.sev} | ${esc(r.title)}${r.note ? `<br>${esc(r.note)}` : ""} | ${esc(r.suggestion)} | ${r.tests.map((t) => `\`${t}\``).join(" ") || "—"} |`);
  }
  out.push("");
  out.push("## 测试电路");
  out.push("");
  out.push("| 电路 | 所属板 | 名称 | 预期规则 |");
  out.push("| --- | --- | --- | --- |");
  for (const p of plugins) {
    for (const tc of p.tests) {
      out.push(`| ${tc.id} | ${p.shortName} | ${esc(tc.name)} | ${tc.expected.map((e) => `\`${e.ruleId}\`(${sevZh[e.severity]})`).join(" ") || "无错误无提醒"} |`);
    }
  }
  out.push("");
  out.push("布局切换行为（TM19 旧文件兼容、TM20 切换确认）由 `src/state/__tests__/editorReducer.test.ts` 与 `src/domain/__tests__/foundation.test.ts` 覆盖。");
  out.push("");

  mkdirSync(join(root, "docs"), { recursive: true });
  writeFileSync(join(root, "docs", "RULES.md"), out.join("\n"));
  console.log(`docs/RULES.md: ${rows.length} rules, ${allTests.length} test circuits`);
} finally {
  await server.close();
}
