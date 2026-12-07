# Screenshot plan

2026-11-28, Android set 2026-12-07 · for version 1.0.0

Which screens to capture, in what order, with which caption, and at what size. The iPhone set
was captured and framed on 2026-11-28: eight of the nine shots are in
[`screenshots/ios/`](screenshots/ios/) (§6). The Android player set was taken on 2026-12-07 on
an Android emulator on this Mac: five shots in [`screenshots/android/`](screenshots/android/)
(§7).

## 1. Sizes

| Store | Set | Size | Count | Notes |
|---|---|---|---|---|
| App Store | iPhone 6.9-inch | **1320 × 2868** portrait (1290 × 2796 and 1260 × 2736 are also accepted) | 1 to 10; plan for 9 | Apple scales them down for smaller iPhones. PNG or JPEG, RGB, no transparency |
| App Store | iPad | None | — | `supportsTablet: false` in `app.config.ts`, so no iPad set is asked for |
| Google Play | Phone | **1080 × 1920** portrait | 2 to 8; plan for 8 | Each side 320–3,840 px, and the long side at most twice the short side. Four or more at 1080 px or wider make the app eligible to be featured. PNG (no transparency) or JPEG |
| Google Play | Feature graphic | 1024 × 500 | 1, required | See [`google-play.md`](google-play.md) §2 |
| Google Play | Tablet | None | — | Optional |

**Simulator:** use **iPhone 17 Pro Max**, which gives 1320 × 2868. This Mac only has an iPhone
18 Pro Max simulator set up; its screenshots may be another size, so either create a 17 Pro Max
(`xcrun simctl create "iPhone 17 Pro Max" com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro-Max`)
or check the 18's size with `sips -g pixelWidth -g pixelHeight shot.png` against the list above.

**Android:** most phones today are 20:9 (for example 1080 × 2400), which breaks Play's 2:1 rule.
That is one more reason to frame them (below): the framed image is exactly 1080 × 1920.

## 2. Framing and captions

Neither store has a caption field, so the caption is part of the image. Decision: **each
screenshot sits on a plain canvas with a caption above it**, no device frame.

- Canvas: background `#F4F6F1`, the size from §1.
- Caption: one line, at most two, in Space Grotesk Bold, ink `#16211B`, centred near the top.
  An optional smaller second line in Inter, `#4A5A50`.
- The screenshot below, scaled to about 85 % of the width, with rounded corners.
- Same layout for both stores, so one design (Keynote, Figma or a script) makes both sets.
- British spelling, sentence case, no full stop on one-line captions.

## 3. The screens, in order

The first three show up in search results, so they explain the game: walk, answer, win.

| # | Screen | Caption (second line) | What must be on screen | Store |
|---|---|---|---|---|
| 1 | P3 Walk to stop | **Walk to each stop** (The map shows the way) | The map with the next stop and its radius, the header "Stop 2 of 5 · 14 pts", the distance (about 250 m), progress marks with ✓ and ✕ | Both |
| 2 | P4 Question | **Answer when you get there** (Fast answers earn a bonus) | "Stop 4", the H.C. Andersen question, four answers, the bonus clock part-drained (about +4) | Both |
| 3 | P4 feedback | **See if you got it right** (With the points and the story behind it) | A right answer: tick, "Right!", "+14 points (10 + 4 speed bonus)", the explanation | Both |
| 4 | P6 Final results (or C9) | **See who comes out on top** | The podium with three or four teams, in their colours with initials | Both |
| 5 | C2 Generate for me | **Zoom the map, get a walk** (QuizWalk makes the route and the questions) | The map after a Refresh, the loop with its stops, the sheet with categories and "8 stops · 3 km · about 55 min" | Both |
| 6 | C4 Route builder | **Or build it yourself** (Drop the pins, write the questions) | The map with 5 stops and the sheet at half height listing them | Both |
| 7 | C6 Share | **Share a five-letter code** (Or the QR code, or a link) | The code in large letters, the QR, a few teams that have joined | Both |
| 8 | C7 Live monitor | **Follow the teams live** | The map with three team markers, the leaderboard sheet, a "Way blocked" alert. Take it within 2 minutes of adding the pretend teams: after that they show as dimmed ("seen 3 min ago"), since the script sets their last-seen time once | Both |
| 9 | P1 Join | **Join with a code. No account needed.** | The walk summary with the time estimate, Solo / Team, the team name, the location card | App Store only |

Play takes eight: rows 1–8. The App Store takes all nine.

**Left out on purpose:** Welcome (its illustration may read as aimed at children, see the Play
target audience), sign-in, Settings (both show "Test build" rows in an emulator build), and the
notification prompts.

## 4. iPhone: how to take them

On the Mac, against the local emulators, so no real data is touched:

1. Start the emulators (as in `user-testing.md` part 1) and build the app in the **Release**
   configuration, so the dev-only *Simulate arrive* button is not on screen:

   ```bash
   cd app && QUALK_EMULATORS=1 npx expo run:ios --configuration Release --device "iPhone 17 Pro Max"
   ```

2. Clean status bar (9:41, full battery and bars):

   ```bash
   xcrun simctl status_bar booted override --time 9:41 --dataNetwork wifi --wifiMode active --wifiBars 3 --cellularMode active --cellularBars 4 --batteryState charged --batteryLevel 100
   ```

3. In the app: *Create a walk* → **Sign in as test creator** (the emulator build's stand-in for
   Apple and Google) → name "Anders". Look up that user's uid in the Emulator UI
   (`http://127.0.0.1:4000` → Authentication).
4. Seed a walk owned by that user, open, with pretend teams for the monitor and the podium:

   ```bash
   node scripts/seed-walk.mjs --owner <uid> --status open --title "Harbour history"
   node scripts/seed-walk.mjs --code <CODE> --team "Harbour Hawks" --answered 3
   node scripts/seed-walk.mjs --code <CODE> --team "Fjord Kids" --answered 2
   node scripts/seed-walk.mjs --code <CODE> --team "Canal Crew" --answered 1 --blocked
   ```

5. Take each screen with `xcrun simctl io booted screenshot 01-walk.png` (and so on). Move the
   simulator with `xcrun simctl location booted set <lat>,<lng>`: the stops' positions are printed
   by the seed script; set a point about 250 m from a stop for shot 1 and on the stop for shots 2
   and 3. On the simulator the compass is unreliable, so P3 shows a text bearing ("north-east")
   instead of the arrow. That is fine; the Android set shows the arrow.
6. For shot 4, finish the walk on the simulator, then end it with
   `node scripts/seed-walk.mjs --code <CODE> --status ended`.
7. For shot 6, create a second walk by hand in the app (C4) with 5 stops near Nyhavn and real
   questions. Shot 5 needs the real routing and Gemini services, so take it on a build with the
   real Firebase config.
8. Afterwards: `xcrun simctl status_bar booted clear`.

Real questions read better than test ones: before shot 2, edit the seeded stop 4 (the Andersen
question) or build the walk by hand.

## 5. Android: how to take them

The set in §7 was taken on an emulator on this Mac instead, which needs no file moved off a
phone; §7 says how. The steps below are for taking them on your own Android phone, with a
production or preview build against the real project.

1. As yourself, build a walk of 4–5 stops near home with good questions, publish it and open it
   (*Today*). For the monitor and podium, add pretend teams with the seed script against the real
   project (same `--team` lines as above, plus `--project qualk-a173e`). Delete the walk when you
   are done: it takes the pretend teams with it.
2. Join it yourself (*Join with code*) and walk to the stops to get shots 1–3.
3. **Take a screenshot:** press the **power** and **volume down** buttons together, briefly. It
   is saved in **Photos** (Google Photos) → **Library** → **Screenshots**.
4. Before each shot, swipe down once and clear the notifications (**Clear all**), so the status
   bar is tidy. Leave pocket mode's "Guiding you" notification; it only shows as a small icon.
5. **Get them to the Mac:** in Google Photos select them → **Share** → **Quick Share** or
   **Drive**, or open [photos.google.com](https://photos.google.com) on the Mac and download them.
6. Frame them onto 1080 × 1920 canvases as in §2.

## 6. The iPhone set, as taken on 2026-11-28

In [`screenshots/ios/`](screenshots/ios/): the framed images to upload (1320 × 2868, PNG, no
alpha channel), and in `raw/` the plain captures (1206 × 2622). Taken against the local
emulators with seeded walks around Nyhavn and Kastellet and pretend teams ("Harbour Hawks",
"Fjord Kids", "Canal Crew"); the creator is "Anders". No real person's data is on any of them.

| File | Screen | Caption (second line) | Note |
|---|---|---|---|
| `01-walk.png` | P3 | Walk to each stop (The map shows the way) | "Stop 2 of 5 · 14 pts", 250 m, a ✓ on stop 1. The text bearing shows, since the simulator has no compass |
| `02-question.png` | P4 | Answer when you get there (Fast answers earn a bonus) | Stop 4, the H.C. Andersen question, "Speed bonus +4" |
| `03-feedback.png` | P4 feedback | See if you got it right (With the points and the story behind it) | "Right! +14 points (10 + 4 speed bonus)" on stop 1, with its explanation |
| `04-results.png` | P6 | See who comes out on top | The podium and all teams |
| — | C2 Generate for me | Zoom the map, get a walk | **Not taken.** Refresh needs openrouteservice, and the emulator here had no ORS key. Take it on a build with the real config, or put `ORS_API_KEY=…` in `functions/.secret.local` and run the emulators (`user-testing.md` part 1) |
| `06-route-builder.png` | C4 | Or build it yourself (Drop the pins, write the questions) | Five stops in Kastellet. The list is scrolled one notch: without ORS the emulator's `reroute` fails and C4 shows its quiet "Couldn't find a walking route" note, which a real build does not |
| `07-share.png` | C6 | Share a five-letter code (Or the QR code, or a link) | Code, QR and link; the joined teams are below the fold |
| `08-live-monitor.png` | C7 | Follow the teams live | Three teams on the map, the "way is blocked" alert, the leaderboard |
| `09-join.png` | P1 | Join with a code. No account needed. | The walk summary, Team / Solo, the team name, the location card |

**Device.** Taken on the **iPhone 18 Pro** simulator, not the 17 Pro Max that §1 names: the
simulator tool needs your approval for each device, and only the 18 Pro had it while you were
away. The framing scales each capture to 80 % of a 1320 × 2868 canvas, which is the 6.9-inch size
App Store Connect asks for, so nothing is lost. The raw 1206 × 2622 captures also fit App Store
Connect's optional 6.3-inch slot. A Release build was used, so no development buttons show.

**Captions** are drawn by [`scripts/frame-screenshot.swift`](../../scripts/frame-screenshot.swift)
(Space Grotesk and Inter from the app's own font packages, §2's layout). To make one again:

```bash
swiftc -O scripts/frame-screenshot.swift -o /tmp/frame
/tmp/frame docs/store/screenshots/ios/raw/01-walk.png docs/store/screenshots/ios/01-walk.png 1320 2868 "Walk to each stop" "The map shows the way"
```

The same script makes Play's 1080 × 1920 images from Android captures: give it `1080 1920`. A
20:9 capture is too tall for 80 % of that width, so the script narrows it until the caption has
its space; iPhone output is unchanged.

**Upload order** (App Store): 01, 02, 03, 04, then 06, 07, 08, 09, and C2 as fifth once taken.

## 7. The Android set, as taken on 2026-12-07

In [`screenshots/android/`](screenshots/android/): the framed images to upload (1080 × 1920,
PNG, no alpha channel), and in `raw/` the plain captures (1080 × 2400). Same captions as the
iPhone set.

| File | Screen | Caption (second line) | Note |
|---|---|---|---|
| `01-walk.png` | P3 | Walk to each stop (The map shows the way) | Walk 5U4GC from Mindeankeret: "Stop 2 of 4 · 10 pts", 220 m, a ✓ on stop 1, and the compass arrow |
| `02-question.png` | P4 | Answer when you get there (Fast answers earn a bonus) | Walk V3JZR, stop 4 at Sankt Annæ Plads: which American president has a memorial bust there. "Speed bonus +5" |
| `03-feedback.png` | P4 feedback | See if you got it right (With the points and the story behind it) | "Right! +13 points (10 + 3 speed bonus)" for Franklin D. Roosevelt, with the 1953 bust explanation |
| `04-results.png` | P6 | See who comes out on top | Final results of V3JZR: Harbour Hawks 75, Fjord Kids 40, Canal Crew 30 |
| `09-join.png` | P1 | Join with a code. No account needed. | "Quiz walk from Nyhavn", 5 stops · 2.5 km, team Harbour Hawks |

**Upload order** (Play): 01, 02, 03, 04, 09. Five is enough: Play asks for 2 to 8, and four or
more at 1080 px wide make the app eligible to be featured. The creator screens (C2, C4, C6, C7)
are not in this set: they need a Google sign-in, which the emulator does not have. Add them from
your phone (§5) if you want all eight.

**How they were taken.** The walks were real ones you made on your phone against the live
project (5U4GC and V3JZR); delete them when the listing is done. The players ran the EAS
preview build (EAS build `0e6b88e0`, the same app code as Play's release 2; release 3 changed
only the creator's map screen and how the arrow is smoothed, not how these screens look) on an
**Android 16 Pixel 7 emulator** (AVD `qualk-shots`, Google Play system image, from Homebrew's
`android-commandlinetools`). Each team was a fresh anonymous player (`adb shell pm clear
com.lmunck.qualk`, then the location and notification permissions granted with `pm grant`),
joined with the code and walked by moving the emulator's GPS in 12 m steps with
`adb emu geo fix <lng> <lat>`. The status bar is SystemUI demo mode (9:41, full battery, Wi-Fi).
No real person's data is on any shot: the team names are made up and the players anonymous.

**Map circle.** On Android the stop's circle stays on the previous stop after you move on
(the arrow and pin are right). For `01-walk.png` the walk was reopened to redraw it. Fixed on
2026-12-07 with `key={stop.id}` on `RadiusCircle` in `app/src/app/play/[walkId]/stop.tsx`; it
reaches phones with the next build.
