# Switch to the micro:bit layout and check a 5V/3V3 conflict

A user opens the layout picker in the toolbar, picks **micro:bit V2 · MBT0009**, the canvas redraws with the micro:bit + MBT0009 shield + 400-hole breadboard, and the check rules switch to the micro:bit set. Importing a circuit that ties the shield 5V to 3V3 reports both the generic short and the micro:bit-specific M03.

## Sub-features

- `switch-layout-picker` lists every installed board plugin as a toolbar option.
- `switch-layout-apply` redraws the canvas with the new board and persists the new `layoutId` in the draft.
- `switch-layout-rules` runs the new board's rule set (M-series on micro:bit; G07 stays UNO-only).
- `switch-layout-confirm` on a non-empty canvas shows a dialog with save-first and no-save options (covered by the `editorReducer` unit tests, TM20).

## How to get to it (user POV)

- Top toolbar, the layout dropdown at the left (shows the current board's short name).
- **打开工程** to import a micro:bit sample from `examples/TM*.breadtwin.json`.

## Driving it with ego-browser

Preconditions:

- `node scripts/verify/verify.mjs doctor --port 5188` reports `ok: true`.
- Empty canvas.

- **Read the picker.** `Array.from(document.querySelectorAll("select.bt-layout-select option"))`. The list contains `UNO R3 · 170孔扩展板` and `micro:bit V2 · MBT0009`.
- **Switch.** `await page.selectOption("select.bt-layout-select", { label: "micro:bit V2 · MBT0009" })` on an empty canvas applies at once. `await page.waitForFunction(() => document.querySelector("svg.breadtwin-svg-canvas")?.getAttribute("viewBox")?.startsWith("0 0 1320"))`. The draft's `layoutId` becomes `microbit-v2-mbt0009`.
- **Import a micro:bit sample.** `await page.setInputFiles("input[type=file]", ["<repo>/examples/TM07-5V_接到_3V3.breadtwin.json"])`. The summary bar reports errors.
- **Read the cards.** The badges are `错误 · G04` and `错误 · M03`. M03 is micro:bit-only; it never appears on UNO.
- **Locate.** `await page.click("loc=css:.bt-issue-card >> nth=0", { label: "focus first issue" })` then `waitForSelector(".bt-issue-card.is-focused")`. Screenshot `1-microbit-tm07-m03.png`; `state.json` holds the options, draft layout, and badges.

## Gotchas

- `text=点击定位` matches every card. Click a card by index (`loc=css:.bt-issue-card >> nth=0`) and never by that label.
- Switching on a non-empty canvas opens a dialog instead of switching; the harness recipe starts empty so it never sees the dialog. The confirm flow is proven by `editorReducer.test.ts` (TM20).
- The micro:bit canvas is 1320×720, not 1120×680. Any helper that hard-codes the UNO viewBox will mis-place pointer events; `scripts/verify/verify.mjs` reads the viewBox from the SVG.
- micro:bit has no courses yet, so the **课程对照** dropdown shows only the UNO experiments while the micro:bit layout is active.
