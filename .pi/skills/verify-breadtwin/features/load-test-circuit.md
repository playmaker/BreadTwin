# Load a test circuit and locate an issue

A user opens a saved `.breadtwin.json` project through the toolbar file picker, the canvas renders it, the check panel lists the expected wiring error, and clicking the issue card highlights the offending wire and component on the canvas.

## Sub-features

- `load-import` imports a project file through **打开工程** and restores components, wires, and the course selection.
- `load-check` shows the expected error count and message in the check panel.
- `load-locate` highlights the canvas objects named by a focused issue card.

## How to get to it (user POV)

- Top toolbar **打开工程** opens a file chooser; pick any `examples/*.breadtwin.json`.
- Right panel **接线检查** lists issues; click a card to locate it.

## Driving it with ego-browser

Preconditions:

- `node scripts/verify/verify.mjs doctor --port 5188` reports `ok: true`.
- Empty canvas.
- The file `examples/TC13-舵机接板载_5V.breadtwin.json` exists at the repo root (an absolute path is required).

- **Import.** Set the hidden file input. `await page.setInputFiles("input[type=file]", ["<repo>/examples/TC13-舵机接板载_5V.breadtwin.json"])`. A toast reads 已载入工程文件 and the canvas shows a servo with three wires.
- **Read the panel.** `await page.waitForFunction(() => document.querySelector(".bt-summary-bar")?.textContent?.includes("错误 1 条"))`. The only card is `错误 · S01` and its message contains 舵机红线接到了板子的 5V.
- **Locate.** Click the card. `await page.click("text=点击定位", { label: "focus S01 issue on canvas" })`. Exactly one `.bt-issue-card.is-focused` exists and the canvas draws the red highlight on the servo and its red wire; screenshot `1-tc13-s01-focused.png`; `state.json` holds the card text and the focused count.

## Gotchas

- The toast auto-dismisses after about 3.6 s; wait on the summary bar text, not on the toast, for the stable condition.
- The check runs live on every edit, so the panel is proof only together with the screenshot of the highlight.
- `S01` must never suggest board 5V. If the card text ever does, that is a product regression, not a doc fix.
