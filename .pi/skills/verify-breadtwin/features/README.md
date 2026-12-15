# BreadTwin verification map

This directory is the maintained source for verifying the user-facing behavior of BreadTwin 面包板孪生台. Read this index before driving the app, then use the matching feature file as the recipe.

## Baseline preconditions

- Launch the built app with `node scripts/verify/verify.mjs launch --port 5188` (isolated from the user's own `make start` on 5178).
- Run `node scripts/verify/verify.mjs doctor --port 5188` and require `ok: true` before the first drive and after any failed drive.
- Every recipe starts from an empty canvas: the harness runs `localStorage.clear()` then reloads. The app rewrites the draft on the next edit.
- Drive only through the ego-browser TaskSpace `breadtwin-verify-<port>`. Never drive the user's own tab or instance.
- Board coordinate reference for canvas holes (UNO, 1120×680 viewBox): mini breadboard hole `bb:c<col>:<t|b><row>` is at `x = 220 + (col-1)*22`, `y = 204 + (row-1)*22` (top) or `358 + (row-1)*22` (bottom). Shield GND strip `shield:GND_1..5` at `x=726`, `y=275+25*(n-1)`; 5V strip at `x=700`. `uno:D9` at `(350,110)`, `uno:A0` at `(440,550)`.
- micro:bit (1320×720 viewBox): signal pin `mbt:P<n>` at `x = 300 + idx*26`, `y = 112` in the order P3 P0 P4 P5 P6 P7 P1 P8 P9 P10 P11 P12 P2 P13 P14 P15 P16 P19 P20; `mbt:5V_*` from `x=534`, `mbt:3V3_*` from `x=638`, `mbt:GND_*` from `x=742` at `y=164`. Breadboard hole `bb:c<col>:t<row>` at `x = 420 + (col-1)*18`, `y = 262 + (row-1)*18` (top, rows f..j) or `398 + (row-1)*18` (bottom, rows e..a).

## Driving conventions

- Start every recipe from the baseline state unless its preconditions say otherwise.
- Use accessible names (`loc=role:button[name='接线']`) and text selectors for DOM controls; use CSS-pixel mouse events only for SVG holes, converting board coordinates with the `toClient` helper in `scripts/verify/verify.mjs`.
- Put a `waitForTimeout(60)` between every `mouse.move`/`down`/`up`; without it the app registers a click instead of a drag.
- Wait for observable state after each action: `page.waitForFunction` on the `breadtwin.draft.v1` draft or on a DOM count.
- Read the persisted circuit with `JSON.parse(localStorage.getItem("breadtwin.draft.v1"))` as the second proof surface.

## Proof and skip reporting

- Capture the action and the resulting state: numbered screenshots plus `state.json` before/after in `artifacts/<run-id>/<feature>/`.
- A screenshot alone is not proof; pair it with the draft read-back (wire endpoints, component pins) or the check panel counts.
- Record the feature ID and entry point used with every artifact.
- Report an unreachable path with the attempted command and the unmet precondition.
- Do not weaken a recipe to make it pass; a failing step is a finding.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order.

1. `Sub-features` lists short IDs with one line for each behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with ego-browser` starts with `Preconditions:` and uses labeled bullets that pair each user action with an exact harness step and observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

## Features

- [Place an LED and wire it](./wire-led.md) covers kit placement, magnetic wire drawing, and dragging an existing wire end to another hole.
- [Load a test circuit and locate an issue](./load-test-circuit.md) covers `.breadtwin.json` import, the check panel, and click-to-locate highlighting.
- [Compare against a course reference](./course-compare.md) covers course selection, loading the reference circuit, and side-by-side compare.
- [Switch to the micro:bit layout](./switch-layout-microbit.md) covers the layout picker, per-board rule switching, and the micro:bit M03 rule.
