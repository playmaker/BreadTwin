#!/usr/bin/env node
// BreadTwin verification harness: drives the real built app through ego-browser
// and writes proof artifacts. Usage:
//   node scripts/verify/verify.mjs launch  [--port 5188] [--run-id <id>]
//   node scripts/verify/verify.mjs doctor  [--port 5188]
//   node scripts/verify/verify.mjs drive <feature> [--port 5188] [--run-id <id>]
//   node scripts/verify/verify.mjs cleanup [--port 5188]
//   node scripts/verify/verify.mjs all     [--port 5188] [--run-id <id>]   (launch + doctor + drive every feature + cleanup)
import { spawn, execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";

const ROOT = process.cwd();
const args = process.argv.slice(2);
const command = args[0];
const flag = (name, fallback) => {
  const idx = args.indexOf(`--${name}`);
  return idx >= 0 ? args[idx + 1] : fallback;
};
const PORT = Number(flag("port", process.env.BREADTWIN_VERIFY_PORT ?? "5188"));
const RUN_ID = flag("run-id", `run-${new Date().toISOString().replace(/[:.]/g, "-")}`);
const URL = `http://127.0.0.1:${PORT}`;
const PID_FILE = join(ROOT, `.breadtwin-${PORT}.pid`);
const ARTIFACTS = join(ROOT, "artifacts", RUN_ID);
const SPACE_NAME = `breadtwin-verify-${PORT}`;

const sh = (cmd, env = {}) => execSync(cmd, { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } });

function launch() {
  mkdirSync(ARTIFACTS, { recursive: true });
  if (!existsSync(join(ROOT, "dist/index.html"))) sh("pnpm build");
  const out = sh(`make start OPEN_BROWSER=0 PORT=${PORT}`).toString().trim();
  console.log(out);
  writeFileSync(join(ARTIFACTS, "launch.log"), `${new Date().toISOString()} port=${PORT} pidfile=${PID_FILE}\n${out}\n`);
  return out;
}

function doctor() {
  const report = { port: PORT, url: URL, pidFile: PID_FILE };
  if (!existsSync(PID_FILE)) {
    report.ok = false;
    report.reason = `no pidfile at ${PID_FILE}; run: node scripts/verify/verify.mjs launch --port ${PORT}`;
    console.log(JSON.stringify(report, null, 2));
    process.exit(1);
  }
  const pid = Number(readFileSync(PID_FILE, "utf8").trim());
  let alive = false;
  try { process.kill(pid, 0); alive = true; } catch {}
  const listeners = sh(`lsof -nP -iTCP:${PORT} -sTCP:LISTEN -Fp`).toString();
  const ownerOk = listeners.includes(`p${pid}\n`);
  const index = fetchIndex();
  report.pid = pid;
  report.processAlive = alive;
  report.portOwnedByUs = ownerOk;
  report.httpStatus = index.status;
  report.titleOk = index.html.includes("<title>BreadTwin 面包板孪生台</title>");
  report.assetRelative = /src="\.\/assets\//.test(index.html);
  report.ok = alive && ownerOk && index.status === 200 && report.titleOk && report.assetRelative;
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exit(1);
}

function fetchIndex() {
  try {
    const html = execSync(`curl -fsS ${URL}/`, { encoding: "utf8" });
    return { status: 200, html };
  } catch (e) {
    return { status: e.status ?? 0, html: "" };
  }
}

const FEATURES = ["wire-led", "load-test-circuit", "course-compare", "switch-layout-microbit"];

const DRIVE_SCRIPTS = {
  "wire-led": `
const page = task.page("p1");
await page.goto(${JSON.stringify(URL)});
await page.waitForSelector("svg.breadtwin-svg-canvas", { state: "visible" });
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector("svg.breadtwin-svg-canvas", { state: "visible" });

const toClient = async (wx, wy) => page.evaluate(([x, y]) => {
  const svg = document.querySelector("svg.breadtwin-svg-canvas");
  const r = svg.getBoundingClientRect();
  const s = Math.min(r.width / 1120, r.height / 680);
  return { x: r.left + (r.width - 1120 * s) / 2 + x * s, y: r.top + (r.height - 680 * s) / 2 + y * s };
}, [wx, wy]);
const settle = () => page.waitForTimeout(60);
const drag = async (a, b) => {
  const p1 = await toClient(a[0], a[1]), p2 = await toClient(b[0], b[1]);
  await page.mouse.move(p1.x, p1.y); await settle();
  await page.mouse.down(); await settle();
  await page.mouse.move((p1.x + p2.x) / 2, (p1.y + p2.y) / 2); await settle();
  await page.mouse.move(p2.x, p2.y); await settle();
  await page.mouse.up(); await settle();
};
await page.click("loc=role:button[name*='LED 发光二极管']", { label: "pick LED from kit" });
const ledSpot = await toClient(396, 446);
await page.mouse.click(ledSpot.x, ledSpot.y, { label: "place LED on breadboard" });
await page.click("loc=role:button[name='接线']", { label: "switch to wire tool" });
await drag([396, 424], [726, 275]);
// Click-click fallback: wire tool also supports click start, click end.
if (!(await page.evaluate(() => JSON.parse(localStorage.getItem("breadtwin.draft.v1") ?? '{"wires":[]}').wires.length))) {
  const a = await toClient(396, 424), b = await toClient(726, 275);
  await page.mouse.click(a.x, a.y, { label: "click wire start hole" });
  await page.mouse.click(b.x, b.y, { label: "click wire end hole" });
}
await page.waitForFunction(() => JSON.parse(localStorage.getItem("breadtwin.draft.v1") ?? "{\\"wires\\":[]}").wires.length === 1, undefined, { timeout: 5000 });
const before = await page.evaluate(() => JSON.parse(localStorage.getItem("breadtwin.draft.v1")));
await page.screenshot({ path: ${JSON.stringify(join(ARTIFACTS, "wire-led", "1-placed-and-wired.png"))} });
await drag([726, 275], [726, 300]);
await page.waitForFunction(() => JSON.parse(localStorage.getItem("breadtwin.draft.v1")).wires[0]?.to?.nodeId === "shield:GND_2", undefined, { timeout: 5000 });
const after = await page.evaluate(() => JSON.parse(localStorage.getItem("breadtwin.draft.v1")));
await page.screenshot({ path: ${JSON.stringify(join(ARTIFACTS, "wire-led", "2-endpoint-moved.png"))} });
writeFileSync(join(ARTIFACTS, "wire-led", "state.json"), JSON.stringify({ before, after }, null, 2));
console.log(JSON.stringify({ feature: "wire-led", beforeWires: before.wires, afterWires: after.wires }));
`,
  "load-test-circuit": `
const page = task.page("p1");
await page.goto(${JSON.stringify(URL)});
await page.waitForSelector("svg.breadtwin-svg-canvas", { state: "visible" });
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector("svg.breadtwin-svg-canvas", { state: "visible" });
const sample = ${JSON.stringify(join(ROOT, "examples", "TC13-舵机接板载_5V.breadtwin.json"))};
await page.setInputFiles("input[type=file]", [sample]);
await page.waitForSelector("text=已载入工程文件", { state: "visible", timeout: 5000 });
await page.waitForFunction(() => document.querySelector(".bt-summary-bar")?.textContent?.includes("错误 1 条"), undefined, { timeout: 5000 });
const issueCard = await page.evaluate(() => document.querySelector(".bt-issue-card")?.textContent?.trim());
await page.click("text=点击定位", { label: "focus S01 issue on canvas" });
await page.screenshot({ path: ${JSON.stringify(join(ARTIFACTS, "load-test-circuit", "1-tc13-s01-focused.png"))} });
const highlight = await page.evaluate(() => document.querySelectorAll(".bt-issue-card.is-focused").length);
writeFileSync(join(ARTIFACTS, "load-test-circuit", "state.json"), JSON.stringify({ issueCard, focusedCards: highlight }, null, 2));
console.log(JSON.stringify({ feature: "load-test-circuit", issueCard, focusedCards: highlight }));
`,
  "switch-layout-microbit": `
const page = task.page("p1");
await page.goto(${JSON.stringify(URL)});
await page.waitForSelector("svg.breadtwin-svg-canvas", { state: "visible" });
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector("svg.breadtwin-svg-canvas", { state: "visible" });
const options = await page.evaluate(() => Array.from(document.querySelectorAll("select.bt-layout-select option")).map((o) => o.textContent.trim()));
if (!options.includes("micro:bit V2 · MBT0009")) throw new Error("micro:bit layout option missing: " + JSON.stringify(options));
await page.selectOption("select.bt-layout-select", { label: "micro:bit V2 · MBT0009" });
await page.waitForFunction(() => document.querySelector("svg.breadtwin-svg-canvas")?.getAttribute("viewBox")?.startsWith("0 0 1320"), undefined, { timeout: 5000 });
const draftLayout = await page.evaluate(() => JSON.parse(localStorage.getItem("breadtwin.draft.v1")).layoutId);
const sample = ${JSON.stringify(join(ROOT, "examples", "TM07-5V_接到_3V3.breadtwin.json"))};
await page.setInputFiles("input[type=file]", [sample]);
await page.waitForFunction(() => document.querySelector(".bt-summary-bar")?.textContent?.includes("错误"), undefined, { timeout: 5000 });
const cards = await page.evaluate(() => Array.from(document.querySelectorAll(".bt-issue-badge")).map((e) => e.textContent.trim()));
await page.click("loc=css:.bt-issue-card >> nth=0", { label: "focus first issue" });
await page.waitForSelector(".bt-issue-card.is-focused", { state: "attached", timeout: 3000 });
await page.screenshot({ path: ${JSON.stringify(join(ARTIFACTS, "switch-layout-microbit", "1-microbit-tm07-m03.png"))} });
writeFileSync(join(ARTIFACTS, "switch-layout-microbit", "state.json"), JSON.stringify({ options, draftLayout, cards }, null, 2));
console.log(JSON.stringify({ feature: "switch-layout-microbit", draftLayout, cards }));
`,
  "course-compare": `
const page = task.page("p1");
await page.goto(${JSON.stringify(URL)});
await page.waitForSelector("svg.breadtwin-svg-canvas", { state: "visible" });
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector("svg.breadtwin-svg-canvas", { state: "visible" });
await page.click("text=课程对照", { label: "open course compare tab" });
await page.selectOption("select.bt-select", { label: "第 9 周（第 2 次） · 电位器可控舵机" });
await page.click("text=载入该实验参考电路到画布", { label: "load reference circuit" });
await page.waitForFunction(() => document.querySelector(".bt-summary-bar")?.textContent?.includes("错误 0 条"), undefined, { timeout: 5000 });
await page.click("text=并排对照", { label: "enable side-by-side compare" });
await page.waitForSelector(".bt-canvas-split.is-split", { state: "attached", timeout: 5000 });
await page.screenshot({ path: ${JSON.stringify(join(ARTIFACTS, "course-compare", "1-side-by-side.png"))} });
const split = await page.evaluate(() => document.querySelectorAll("svg.breadtwin-svg-canvas").length);
writeFileSync(join(ARTIFACTS, "course-compare", "state.json"), JSON.stringify({ canvases: split }, null, 2));
console.log(JSON.stringify({ feature: "course-compare", canvases: split }));
`,
};

function ego(scriptBody, label) {
  const wrapped = `
const { writeFileSync, mkdirSync } = await import("node:fs");
const { join } = await import("node:path");
const ARTIFACTS = ${JSON.stringify(ARTIFACTS)};
const ROOT = ${JSON.stringify(ROOT)};
mkdirSync(ARTIFACTS, { recursive: true });
for (const f of ${JSON.stringify(FEATURES)}) mkdirSync(${JSON.stringify(ARTIFACTS)} + "/" + f, { recursive: true });
const SPACE_NAME = ${JSON.stringify(SPACE_NAME)};
let task;
const entry = (await listTaskSpaces()).find((s) => s.name === SPACE_NAME && s.ownership !== "user");
if (entry) task = await taskSpace(entry.id);
else task = await taskSpace(SPACE_NAME);
const page = task.page("p1") ?? (await task.pages())[0];
console.log(JSON.stringify({ taskSpaceId: task.spaceId }));
${scriptBody.replace(/const page = task\.page\("p1"\);/g, "")}
`;
  const out = execSync(`ego-browser nodejs <<'EGOEOF'\n${wrapped}\nEGOEOF`, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return out;
}

function drive(feature) {
  mkdirSync(join(ARTIFACTS, feature), { recursive: true });
  const body = DRIVE_SCRIPTS[feature];
  if (!body) {
    console.error(`unknown feature "${feature}". known: ${FEATURES.join(", ")}`);
    process.exit(1);
  }
  doctor();
  let out = "";
  try {
    out = ego(body, feature);
  } catch (e) {
    out = `${e.stdout ?? ""}\n${e.stderr ?? ""}\n${e.message}`;
    writeFileSync(join(ARTIFACTS, feature, "drive.log"), out);
    console.error(`drive "${feature}" failed (see ${join(ARTIFACTS, feature, "drive.log")}):\n${out}`);
    process.exit(1);
  }
  writeFileSync(join(ARTIFACTS, feature, "drive.log"), out);
  console.log(out.trim());
}

function cleanup() {
  const notes = [];
  if (existsSync(PID_FILE)) {
    try { notes.push(sh(`make stop PORT=${PORT}`).toString().trim()); } catch (e) { notes.push(`stop failed: ${e.message}`); }
  }
  try {
    const out = execSync(`ego-browser nodejs -e 'const e=(await listTaskSpaces()).find(s=>s.name===${JSON.stringify(SPACE_NAME)}&&s.ownership!=="user");if(e){const t=await taskSpace(e.id);await t.finish({keep:[]});console.log("closed ego space "+e.id)}else{console.log("no ego space to close")}'`, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    notes.push(out.trim());
  } catch (e) { notes.push(`ego cleanup: ${e.message}`); }
  notes.push(`evidence kept at ${ARTIFACTS}`);
  console.log(notes.join("\n"));
  writeFileSync(join(ARTIFACTS, "cleanup.log"), notes.join("\n") + "\n");
}

if (command === "launch") launch();
else if (command === "doctor") doctor();
else if (command === "drive") drive(args[1]);
else if (command === "cleanup") cleanup();
else if (command === "all") {
  launch();
  doctor();
  for (const f of FEATURES) drive(f);
  cleanup();
  const kept = existsSync(ARTIFACTS) ? readdirSync(ARTIFACTS) : [];
  console.log(`evidence after cleanup: ${kept.length} entries in ${ARTIFACTS}`);
} else {
  console.log("usage: verify.mjs <launch|doctor|drive <feature>|cleanup|all> [--port N] [--run-id ID]");
  process.exit(1);
}
