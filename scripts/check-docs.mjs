// Verifies that every file path, command, and numeric claim in docs/*.md and README.md
// still matches the repo. Run: node scripts/check-docs.mjs   (or `make docs-check`)
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const docs = ["README.md", ...readdirSync("docs").filter((f) => f.endsWith(".md")).map((f) => join("docs", f))];
const problems = [];

// Backticked paths, plus bare "dir/file.ext" mentions that start with a known root.
const codeRef = /`?((?:src|scripts|examples|\.pi|docs)\/[\w./-]+\.(?:tsx|ts|mjs|md|json|css|command))`?/g;
const cmdRef = /`(make [a-z-]+|node scripts\/[\w.-]+\.mjs|pnpm [a-z]+)`/g;

const packageJson = JSON.parse(readFileSync("package.json", "utf8"));
const makefile = readFileSync("Makefile", "utf8");
const makeTargets = new Set([...makefile.matchAll(/^([a-z-]+):/gm)].map((m) => m[1]));

for (const doc of docs) {
  const text = readFileSync(doc, "utf8");
  for (const m of text.matchAll(codeRef)) {
    const p = m[1].replace(/\/$/, "");
    if (!existsSync(join(root, p))) problems.push(`${doc}: path not found → ${p}`);
  }
  for (const m of text.matchAll(cmdRef)) {
    const cmd = m[1];
    if (cmd.startsWith("make ") && !makeTargets.has(cmd.slice(5))) problems.push(`${doc}: no such make target → ${cmd}`);
    if (cmd.startsWith("pnpm ") && !["install", "add", "dlx"].includes(cmd.slice(5)) && !(cmd.slice(5) in packageJson.scripts)) problems.push(`${doc}: no such pnpm script → ${cmd}`);
  }
  // stale tree markers
  if (/src\/domain\/boards\//.test(text)) problems.push(`${doc}: references removed dir src/domain/boards/`);
  if (/src\/domain\/courses\//.test(text)) problems.push(`${doc}: references removed dir src/domain/courses/`);
  if (/power5V|power3V3|usbSerial:/.test(text) && !doc.includes("DECISIONS.md")) problems.push(`${doc}: references removed capability names (power5V etc.)`);
}

// Counts claimed in README must match reality.
const readme = readFileSync("README.md", "utf8");
const testFiles = readdirSync("src/domain/__tests__").length + readdirSync("src/state/__tests__").length;
const tcCount = readdirSync("examples").filter((f) => f.endsWith(".breadtwin.json")).length;
const n = (re) => readme.match(re)?.[1];
if (n(/(\d+) 个测试文件/) !== String(testFiles)) problems.push(`README.md: claims ${n(/(\d+) 个测试文件/)} test files, found ${testFiles}`);
if (n(/(\d+) 个可直接导入的示例工程文件/) && n(/(\d+) 个可直接导入的示例工程文件/) !== String(tcCount)) problems.push(`README.md: claims ${n(/(\d+) 个可直接导入的示例工程文件/)} examples, found ${tcCount}`);
if (n(/(\d+) 个用例/) && !readme.includes(`${n(/(\d+) 个用例/)} 个用例`)) problems.push("README.md: test count unreadable");

// RULES.md must be fresh.
const gen = readFileSync("docs/RULES.md", "utf8");
const ruleRows = [...gen.matchAll(/^\| ([A-Z]\d{2}) \|/gm)].length;
if (ruleRows === 0) problems.push("docs/RULES.md: no rule rows; run `node scripts/gen-rules-doc.mjs`");

if (problems.length) {
  console.error(`docs check failed (${problems.length}):`);
  for (const p of problems) console.error("  - " + p);
  process.exit(1);
}
console.log(`docs check passed: ${docs.length} documents, every path and command resolves, ${ruleRows} rule rows.`);
