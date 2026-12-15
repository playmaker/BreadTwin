# Place an LED and wire it

A user picks an LED from the kit palette, drops it onto the mini breadboard, switches to the wire tool, drags a wire from a breadboard hole to a shield GND hole, and then drags the already-connected wire end to a different GND hole. The circuit updates in the check panel and in the persisted draft.

## Sub-features

- `wire-led-place` places a component from the kit tile onto a breadboard hole with pin snapping.
- `wire-led-draw` draws a wire by dragging between two holes in wire mode.
- `wire-led-remove-end` drags an existing wire end from one hole to another.

## How to get to it (user POV)

- Left sidebar **套件元件** tab, kit tile **LED 发光二极管**; then click a breadboard hole.
- Top toolbar **接线** button (or press `W`), then press-drag from a hole to another hole, or click two holes in turn.
- In any mode, press-drag the round end of a wire onto another empty hole.

## Driving it with ego-browser

Preconditions:

- `node scripts/verify/verify.mjs doctor --port 5188` reports `ok: true`.
- Empty canvas (harness cleared `localStorage` and reloaded).
- Wire tool is not already mid-wire (`Esc` cancels if the banner says 请点击目标孔位).

- **Pick the LED.** Click the kit tile. `await page.click("loc=role:button[name='LED 发光二极管 可弯脚']", { label: "pick LED from kit" })`. The tile shows the active outline and the canvas banner reads 放置模式.
- **Place it.** Click the hole at board `(396,446)` (`bb:c9:b5`). `await page.mouse.click(spot.x, spot.y, { label: "place LED on breadboard" })`. The draft gains one `led` component with `anode.nodeId === "bb:c9:b5"` and `cathode.nodeId === "bb:c10:b5"`.
- **Switch tool.** Click the toolbar. `await page.click("loc=role:button[name='接线']", { label: "switch to wire tool" })`. The banner reads 磁吸接线模式.
- **Draw the wire.** Drag from `(396,424)` (`bb:c9:b4`, the row above the LED) to `(726,275)` (`shield:GND_1`) using the harness `drag` helper with 60 ms between pointer events. If the draft still has no wire, fall back to clicking the two holes in turn. The draft has one wire `bb:c9:b4 → shield:GND_1`; screenshot `1-placed-and-wired.png`.
- **Move the end.** Drag from `(726,275)` to `(726,300)` (`shield:GND_2`). The same wire now reads `bb:c9:b4 → shield:GND_2`; screenshot `2-endpoint-moved.png`; `state.json` holds both drafts.

## Gotchas

- Dropping the `waitForTimeout(60)` between pointer events makes the app see a click, the wire ends on the wrong hole, and the first `waitForFunction` times out.
- The hole above the LED is covered by the LED body. This is intended: empty holes win over component bodies, so the drag must start on the hole, not on the LED.
- `shield:GND_1` and `shield:GND_2` are on the same GND bus, so moving the end changes no check result. Proof is the draft read-back, not the panel.
