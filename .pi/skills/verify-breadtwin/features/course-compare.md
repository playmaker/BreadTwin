# Compare against a course reference

A user switches to the **课程对照** tab, selects a DFR0100 experiment, loads its reference circuit onto the canvas, checks that it passes with zero errors, and turns on side-by-side compare to see the read-only reference next to the working canvas.

## Sub-features

- `compare-select` selects a course experiment and shows its parts list, pin table, and tips.
- `compare-load` loads the reference circuit onto the canvas and the check panel reports 错误 0 条.
- `compare-side-by-side` renders a second read-only canvas with the reference circuit.

## How to get to it (user POV)

- Left sidebar **课程对照** tab, dropdown 选择 DFR0100 课程实验.
- Button **载入该实验参考电路到画布**.
- Segmented control **并排对照** or **半透明叠加**.

## Driving it with ego-browser

Preconditions:

- `node scripts/verify/verify.mjs doctor --port 5188` reports `ok: true`.
- Empty canvas.

- **Select the course.** `await page.click("text=课程对照", { label: "open course compare tab" })` then `await page.selectOption("select.bt-select", { label: "第 9 周（第 2 次） · 电位器可控舵机" })`. The sidebar shows the experiment summary and pin table.
- **Load the reference.** `await page.click("text=载入该实验参考电路到画布", { label: "load reference circuit" })`. The canvas shows a servo, a power supply, and a potentiometer; `await page.waitForFunction(() => document.querySelector(".bt-summary-bar")?.textContent?.includes("错误 0 条"))`.
- **Compare side by side.** `await page.click("text=并排对照", { label: "enable side-by-side compare" })` then `await page.waitForSelector(".bt-canvas-split.is-split", { state: "attached" })`. Exactly two `svg.breadtwin-svg-canvas` elements exist; screenshot `1-side-by-side.png`; `state.json` holds `canvases: 2`.

## Gotchas

- The course label text includes the week and the full title; match it exactly with `selectOption(..., { label })` or the select is left unchanged and the load button does nothing.
- Loading a reference circuit overwrites the current canvas. Start from the empty baseline or accept the replacement.
- The right-hand reference pane is read-only: it ignores pointer events by design, so do not expect a selection outline there.
