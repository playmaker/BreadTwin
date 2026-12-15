---
name: verify-breadtwin
description: Launch, health-check, drive, and prove the BreadTwin 面包板孪生台 web app (offline UNO R3 + breadboard wiring workbench) through ego-browser on the built dist/ bundle. Use to verify UI or canvas behavior end to end, to capture screenshot + localStorage proof artifacts, or when a change touches src/ui, src/state, or the SVG canvas and unit tests cannot show the user-visible result.
---

# Verify BreadTwin

BreadTwin is a Vite + React + SVG single-page app. Users touch one surface: the canvas workbench at `http://127.0.0.1:<port>/` (top toolbar, left kit/course sidebar, center SVG canvas, right inspector and check panel). There is no API, login, or backend. All persistence is the browser `localStorage` key `breadtwin.draft.v1` (plus `breadtwin.customRef.v1` and `breadtwin.prefs.v1`), which makes stored state a legitimate second proof surface next to screenshots.

Unit tests (`make test`, 41 Vitest cases incl. TC01–TC22) cover the pure domain layer. This skill covers what they cannot: pointer interaction on the SVG canvas, drag-and-drop, file import, visual layout, and the real production bundle.

## Harness

All driving goes through `ego-browser` (Ego Lite Chromium, installed at `/Applications/ego lite.app`). Read the `ego-browser` skill before the first run of a session (`ego-browser skill`). The helper wraps it so you never hand-write browser scripts:

```bash
node scripts/verify/verify.mjs <launch|doctor|drive <feature>|cleanup|all> [--port 5188] [--run-id <id>]
```

Features: `wire-led`, `load-test-circuit`, `course-compare`, `switch-layout-microbit` (one per file in `features/`). `all` runs launch → doctor → every feature → cleanup.

Every run gets an isolated instance and an isolated ego TaskSpace named `breadtwin-verify-<port>`, so two runs on different ports never share a server, a browser tab, or a `localStorage` origin. Defaults: port `5188`, run id `run-<timestamp>`, artifacts in `artifacts/<run-id>/` (git-ignored).

## Launch

From the repo root, on a clean checkout:

```bash
node scripts/verify/verify.mjs launch --port 5188 --run-id smoke
```

This builds `dist/` if missing (`pnpm build`) and runs `make start OPEN_BROWSER=0 PORT=5188`, which starts `python3 -m http.server` bound to `127.0.0.1` only, writing `.breadtwin-5188.pid` and `.breadtwin-5188.log`. `make start` refuses to start if the port is already owned by a foreign process. Readiness is `curl -fsS http://127.0.0.1:5188/` returning the HTML with `<title>BreadTwin 面包板孪生台</title>`. No seed data exists or is needed: the app opens with an empty canvas and writes a draft on first edit.

Use a non-default port (anything but `5178`, which is the user's own `make start`) so verification never drives the user's instance.

## Doctor

Run first whenever anything looks off, and again after any failed drive:

```bash
node scripts/verify/verify.mjs doctor --port 5188
```

Exit `0` with `ok: true` only when: the PID file exists, the process is alive, `lsof` shows that PID owns the listening port, HTTP returns 200, the title matches, and `index.html` references `./assets/` (relative base, offline build). Any other result means do not drive; `launch` again or pick another port.

## Drive

Each feature has one recipe in `features/<name>.md`; the harness script `scripts/verify/verify.mjs` holds the matching ego-browser script in `DRIVE_SCRIPTS`. To drive one:

```bash
node scripts/verify/verify.mjs drive wire-led --port 5188 --run-id smoke
```

Stable handles used by the recipes (keep these in the app or update the map):

- Toolbar buttons by accessible name: `loc=role:button[name='接线']`, `name='选择'`, `name='打开工程'`.
- Kit tiles by accessible-name substring: `loc=role:button[name*='LED 发光二极管']` (the tile's accessible name also contains the thumbnail SVG's `+`/`-`/part text, so use `name*=` and the tile name only).
- Sidebar tabs by text: `text=套件元件`, `text=课程对照`; course dropdown `select.bt-select`.
- Layout picker `select.bt-layout-select` (one `<option>` per installed board plugin).
- Canvas root `svg.breadtwin-svg-canvas` (viewBox differs per board; read it instead of hard-coding). check panel `.bt-summary-bar`, `.bt-issue-card`, `.bt-issue-card.is-focused`; split compare `.bt-canvas-split.is-split`.
- File import input `input[type=file]` (set with `page.setInputFiles` using an absolute path under `examples/`).
- SVG canvas has no DOM semantics for holes. Convert board coordinates to CSS pixels through `page.evaluate` using the SVG `getBoundingClientRect` and the 1120×680 viewBox (the `toClient` helper in the harness). Known board coordinates live in the recipe file.

Driving rules that the harness already follows and hand-written scripts must too:

- Pointer gestures need a `waitForTimeout(60)` between `move`/`down`/`move`/`up`, or the React pointer handlers see the end position before the drag threshold and treat it as a click.
- Prefer `page.click` on DOM controls; use `mouse` only for canvas holes.
- After an action, wait on observable state (`page.waitForFunction` on `localStorage` draft or a DOM count), not a fixed sleep.
- Read app state through `page.evaluate(() => JSON.parse(localStorage.getItem("breadtwin.draft.v1")))`: it is the persisted circuit and the cheapest ground truth.

## Evidence

Proof for one feature is a directory `artifacts/<run-id>/<feature>/` containing:

- `state.json`: the persisted draft or DOM facts before and after the action (machine-checkable).
- Numbered screenshots `1-*.png`, `2-*.png`: the action and the resulting state, app visible.
- `drive.log`: ego-browser stdout, plus stderr when the drive failed.

Standards: drive the real user path (toolbar, kit tile, hole drag, file input) and never call internal setters or mutate `localStorage` to produce the end state. Capture before and after. Verify the side effect (`state.json` wire endpoints, issue count) alongside the picture. The app has no network boundary, so nothing is mocked. Clearing `localStorage` at the start of a recipe is the documented reset to the empty-canvas baseline and is the only direct storage write allowed.

## Cleanup

```bash
node scripts/verify/verify.mjs cleanup --port 5188 --run-id smoke
```

Stops only the instance this run started (via its PID file through `make stop PORT=<port>`, never by process name), closes the ego TaskSpace `breadtwin-verify-<port>` with `finish({ keep: [] })`, and writes `cleanup.log`. It never deletes `artifacts/`; confirm the directory still exists afterwards. If a drive crashed before cleanup, run `cleanup` with the same `--port` and `--run-id` to clear the server, the tab, and the PID file.

## Helpers

- `scripts/verify/verify.mjs` (executable) is the only helper. Its `DRIVE_SCRIPTS` object is the source of truth for browser steps; `features/*.md` describe them from the user's point of view. Change both together.
