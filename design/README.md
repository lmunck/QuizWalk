# Design reference

The screen designs QuizWalk's screens are based on, exported from a design canvas, and the app
icon's sources. Open any `*.dc.html` in a browser.

- `canvas.json`: the board layout, screen titles and the gap notes G1–G6.
- `Flow.dc.html`: the app's overall flow.
- The screen IDs C1–C9 (creator), P1–P6 (participant) and G1–G6 are the ones
  [`docs/spec.md`](../docs/spec.md) §3 uses.
- `icon/`: the app icon, the Android adaptive-icon layers, the notification icon and the splash
  screen as SVG, with `render.sh` to make the PNGs the app uses.

**The app is the reference where it and the mockups differ.** The mockups are not kept up to
date: screens such as the Arrived step before each question, the answer rows in C5 and the walk
menu are described in [`docs/spec.md`](../docs/spec.md) §3, and the colours, type and sizes in
§14 and `app/src/theme/tokens.ts`. Some mockups show things the app doesn't do (an App Clip or
web play, teams spread over several phones, a countdown).

The export doesn't include `support.js`, so dynamic parts (`{{…}}`) and accent-coloured buttons
don't render. The intended values are in each file's `<script>` block.
