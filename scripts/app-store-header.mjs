#!/usr/bin/env node
// Draws the App Store product page header (docs/store/app-store.md §3, "Header"): 5244 × 2950,
// the icon's street map at full width with a dotted walk and three question pins, no text and no
// logo. The page lays the app's icon, name and Get button over the header's lower part, and an
// iPhone held upright shows only about the middle half of its width and the top 60% of its
// height, so the middle pin and its neighbours sit in that part.
//
//   node scripts/app-store-header.mjs > /tmp/header.svg
//   rsvg-convert -w 5244 -h 2950 -b '#14502F' /tmp/header.svg -o docs/store/app-store-header.png
//
// Colours and the pin's shape are the icon's (design/icon/icon.svg).
const W = 5244;
const H = 2950;

// The walk, through these points as a Catmull-Rom curve.
const way = [
  [380, 2250],
  [1150, 1880],
  [1720, 1330],
  [2622, 1520],
  [3520, 1260],
  [4300, 1520],
  [4930, 1020],
];

function catmull(p0, p1, p2, p3, t) {
  const f = (a, b, c, d) =>
    0.5 *
    (2 * b +
      (-a + c) * t +
      (2 * a - 5 * b + 4 * c - d) * t * t +
      (-a + 3 * b - 3 * c + d) * t * t * t);
  return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])];
}

const samples = [];
for (let i = 0; i < way.length - 1; i++) {
  const p0 = way[Math.max(i - 1, 0)];
  const p3 = way[Math.min(i + 2, way.length - 1)];
  for (let s = 0; s < 200; s++) samples.push(catmull(p0, way[i], way[i + 1], p3, s / 200));
}
samples.push(way[way.length - 1]);

// White dots every 125 px along the walk, as the icon's.
const dots = [];
let since = 0;
for (let i = 1; i < samples.length; i++) {
  since += Math.hypot(samples[i][0] - samples[i - 1][0], samples[i][1] - samples[i - 1][1]);
  if (since >= 125) {
    dots.push(samples[i]);
    since = 0;
  }
}
const near = (p, q, r) => Math.hypot(p[0] - q[0], p[1] - q[1]) < r;

// Pins stand with their tip on the walk. The icon's pin is 456 wide, 570 tall, tip at (600, 772).
const pins = [
  { at: way[2], scale: 1.0 },
  { at: way[3], scale: 1.7 },
  { at: way[4], scale: 1.0 },
  { at: way[6], scale: 0.8 },
];
const pin = ({ at: [x, y], scale }) => `
  <g transform="translate(${x} ${y}) scale(${scale}) translate(-600 -772)">
    <ellipse cx="600" cy="772" rx="78" ry="18" fill="#000" opacity="0.16"/>
    <path d="M600 772 C 540 690, 372 586, 372 430 A 228 228 0 1 1 828 430 C 828 586, 660 690, 600 772 Z" fill="#FFFFFF"/>
    <path d="M520 368 C 520 304, 566 268, 612 268 C 666 268, 700 306, 700 352 C 700 404, 650 420, 624 446 C 608 462, 604 474, 604 506" fill="none" stroke="#1F6F4A" stroke-width="60" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="604" cy="590" r="36" fill="#1F6F4A"/>
  </g>`;

// Streets: the icon's wide and narrow white lines, a little off square.
const wide = [
  [-100, 560, W + 100, 380],
  [-100, 1240, W + 100, 1080],
  [-100, 2080, W + 100, 1960],
  [620, -100, 760, H + 100],
  [2020, -100, 2140, H + 100],
  [3300, -100, 3460, H + 100],
  [4620, -100, 4780, H + 100],
];
const narrow = [
  [-100, 1660, W + 100, 1540],
  [-100, 2600, W + 100, 2520],
  [1320, -100, 1420, H + 100],
  [2760, -100, 2860, H + 100],
  [3980, -100, 4100, H + 100],
];
const line = ([x1, y1, x2, y2]) => `<path d="M${x1} ${y1} L${x2} ${y2}"/>`;

const start = way[0];
const round = (n) => Math.round(n * 10) / 10;
process.stdout
  .write(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2C8C5F"/><stop offset="1" stop-color="#14502F"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#g)"/>
  <g stroke="#FFFFFF" stroke-opacity="0.07" stroke-width="130" fill="none" stroke-linecap="round">${wide.map(line).join('')}</g>
  <g stroke="#FFFFFF" stroke-opacity="0.05" stroke-width="60" fill="none">${narrow.map(line).join('')}</g>
  <g fill="#FFFFFF">${dots
    .filter((d) => !near(d, start, 200) && !pins.some((p) => near(d, p.at, 60 * p.scale)))
    .map(([x, y]) => `<circle cx="${round(x)}" cy="${round(y)}" r="40"/>`)
    .join('')}</g>
  <circle cx="${start[0]}" cy="${start[1]}" r="95" fill="#1F6F4A" stroke="#FFFFFF" stroke-width="38"/>
  ${pins.map(pin).join('')}
</svg>
`);
