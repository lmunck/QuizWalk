# QuizWalk specification

What QuizWalk does: its screens, game rules, data model, security rules, server functions and the
promises it makes about location and privacy. How the code is put together is in
[`architecture.md`](architecture.md), and how a walk is generated in
[`generation.md`](generation.md). Screen IDs (C1–C9, P0–P6, G1–G6, S1) match the mockups in
[`/design`](../design/README.md); where a mockup and §3 differ, §3 is what the app does.

QuizWalk does one loop well:

> A creator generates or writes a quiz walk and shares a code → teams walk to each stop, answer, and
> see the leaderboard → the creator ends the walk and results are shared.

Anything outside that loop is in [§16 Not built](#16-not-built).

---

## 1. Foundations

| Area      | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Apps      | One Expo (React Native + TypeScript) app for iOS and Android. The same app creates walks and plays them.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Web       | No web app. Static pages on `qualk.dk` (Firebase Hosting) only: landing, privacy, `/play` fallback, link-verification files.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Backend   | Firebase: Firestore, Auth, Cloud Functions (2nd gen, TypeScript), App Check. Blaze plan with a budget alert.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Region    | Firestore and Functions in `europe-west1`. A Firestore region cannot be changed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Identity  | iOS bundle ID `com.lmunck.Qualk`, which keeps the app's existing App Store record (Team `3JMZLMZVTS`). Android package `com.lmunck.qualk`.                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Name      | "QuizWalk" in the app and on Google Play; "QuizWalk: Walking Quiz" on the App Store, where "QuizWalk" is taken. Code and IDs use `qualk`.                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Language  | The screens are in English. A walk's questions are in English or Danish, its _quiz language_ ([`generation.md`](generation.md), Quiz languages).                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Maps      | `react-native-maps`: Apple Maps on iOS, Google Maps on Android. Draggable pins in the editor.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Routing   | OpenRouteService (OSM-based, `foot-walking`, at `api.heigit.org/openrouteservice`), called only from Cloud Functions, behind one swappable module. A generated route fits the creator's map view (§3 C2, §8).                                                                                                                                                                                                                                                                                                                                                                                |
| Content   | A shared **question bank** by category, filled ahead of time: a seed bank written by Claude Code sessions (a writer model and an independent reviewer on a different model) in `content/question-bank/`, and a set written and fact-checked by Gemini. In production, Google's Gemini API writes top-ups for English pools and _Local_ questions, and a second, stronger Gemini model fact-checks them. _Local_ questions are built from Wikidata's facts and written from Wikipedia about places on the route, and kept per place. Generating a walk never waits for a language model (§8). |
| Locations | Firestore `GeoPoint`. No geohash: nothing is queried by proximity. Distances are computed on the phone.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Cheating  | Accepted risk. The full quiz, correct answers included, is downloaded to the phone for offline play. No money is involved. Points are still calculated on the server.                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Push      | `expo-notifications` + Expo Push Service.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

---

## 2. Roles and accounts

- **Creator**: signs in with Apple (iOS) or Google (both platforms), Apple first on iOS. A small
  _Sign in with email_ below them opens accounts made in the Firebase console, for app review; the
  app never creates one and has no password reset.
- **Participant**: no account. Uses Firebase **anonymous auth**, one per app install. If a
  participant later signs in as a creator on the same phone, the anonymous account is _linked_, so
  nothing is lost.
- A creator can also play other people's walks. There are no separate app modes.
- **The creator's name** is what players see ("Waiting for Anders"). Apple hands over a name only on
  the very first sign-in and sometimes not at all, so the first sign-in ends with one field, _Your
  name, as players see it_, prefilled with the first name when one came through, so a creator who
  just taps Continue doesn't show strangers their full name. It can be changed in Settings, and a
  walk picks up the new name when it is next published or opened.
- **Signing in never costs a player their walk.** If this phone has a walk in progress and the
  Apple/Google account already exists (so the two cannot be merged), sign-in is refused with "Finish
  or leave your walk first". Signing out while a walk is in progress warns that the walk will be
  lost on this phone.
- **First run:** a join link goes straight to P1, with no welcome screen and no sign-in. Otherwise
  the Welcome screen (G1) offers two equal choices, _Join a walk_ and _Create a walk_.
- **Sign-in is asked for only when someone first taps _Create a walk_ / _New quiz walk_.** Nobody
  who only wants to play sees a sign-in button as the main action.

---

## 3. Screens

### Creator

| ID  | Screen          | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Home – my walks | Sections: **Playing** (walks joined on this phone, always first) / Live / Ready / Drafts / Finished. Tapping a card goes where the walk is: Playing → the player's current screen, Live → C7, Ready → C6, Draft → C4, Finished → C9. Ready cards show the join code and how many teams have joined. Live and Playing cards of a week-long walk show "Open until Sun 29 Nov". A walk being generated shows "Generating…" and opens C3. Each of the creator's cards has a ⋯ menu: _Duplicate_, _Delete_ (confirm; not offered while open). "Join with code" opens the join sheet (P0). The avatar opens Settings (S1). Someone who has not signed in sees Playing plus _Join with code_ and _New quiz walk_.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| C2  | Create quiz     | Two equal options, **Generate for me** and **Build it myself**. _Build it myself_ asks only for a title, then goes to C4 with an empty route and a **Start** pin at the creator's location. The Start pin is where teams meet; it is dragged like any other pin. _Generate for me_ is a **map screen**: zooming sets the walk's size and rotating the map sets its direction. The route goes up the screen from a **Start** pin fixed at the bottom centre, and the map moves under the pin. The screen opens on the creator's location, and panning picks another start. There is **no distance limit**. Tilt is off; zooming and turning are by pinch and twist. Beside the map sit a search for a town or place and a _My location_ button, which move the map so the place sits under the Start pin, and a compass button back to north-up. The sheet's handle hides the quiz options (Refresh and Next stay), which gives a small screen more map; the place under the Start pin stays put. The sheet holds the quiz: **Questions in** English or Danish (a new walk starts in the phone's language when there are questions in it, else English), **Auto** or one or more categories (§8; _Local_ is one of them; only categories with questions in the chosen language are offered), difficulty (Kids/Mixed/Expert), and questions (stepper, 4–12). The number of questions follows the view's length, about one per 350 m, until the creator changes it. **Refresh** makes a walking loop with its stops that fits the visible map. Nothing is drawn before the first Refresh, and moving the map changes nothing until the next one. A second Refresh on the same view gives a different route. When the loop would be shorter than 150 m per question, Refresh is disabled with "Zoom out, or choose fewer questions". After a Refresh, a line sums the walk up: "8 stops · 3 km · about 55 min" (§4 time estimate). Changing the number of questions after a Refresh spaces the stops again along the same loop; when the loop is too short for them, Next says so. **Next** creates the draft and goes to C3. Generated walks are loops, with no shape choice and no free-text topic. |
| C3  | Generating      | Driven live by a `generationJobs` document. A short wait of a few seconds with the steps _Naming stops_ and _Picking questions_. Can be left: generation continues and the draft shows "Generating…" on Home. A failure state offers _Try again_ or _Add stops manually_. Done state: _Review route & questions_ (primary) and _**Play it myself — no spoilers**_, which publishes, opens for _Today_ and joins solo in one step without showing the questions (offered only when nothing blocks publishing).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| C4  | Route builder   | Reorder stops (drag the handle, or _Move up_ / _Move down_), drag pins, add a stop (G2), delete. A pin drags at once, with no tap first; on iPhone it is drawn lifted above the finger while it moves and lands where it was drawn (Google Maps on Android lifts it itself). A Danish walk's summary line ends "· Danish questions". The sheet has three heights (peek / half / full) so a 12-stop list can be reordered. **Tap a row = edit (C5); drag its handle = reorder.** Tapping a pin selects its row, and the reverse. The title is edited in the sheet header. Rows mark _blocking problems_ (no question, fewer than 2 answers, no correct answer) in the error style and _warnings_ ("Pin is on water", "Off path", "Check this answer" for `unverified`) in a quieter style. _Publish & share_ is always tappable and lists what blocks it. "New route" appears only on generated walks: it confirms, naming what is lost (the stop positions and any _Local_ questions), then opens C2's map screen on the walk's area, and trivia questions are kept in their order. **Preview** steps through the questions as players will see them, with no location and nothing saved. Rerouting happens when the pins settle, not on every drag: the editor saves each change at once, so C4 calls `reroute` once the pins have stayed put for about 2 seconds, and at once on _Publish_ or on leaving. Until it returns, the distance is straight lines, "as the crow flies". The map credits "© OpenStreetMap contributors · openrouteservice".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| C5  | Edit stop       | Scrolls. Place name, question, 2–4 answers, explanation (optional; shown after answering), hint (optional; shown on arrival, before the question), radius 25/40/**60** m (**default 40**) with a one-line helper ("Bigger is easier to trigger in tight streets"). **Answers are rows**: a text field with a "correct" radio, plus add/remove. **Pin:** tapping the mini map opens a full-screen _Move pin_ where the map moves under a fixed crosshair, with _Use my location_. **Swap question** offers another question from the bank (§8), or another question about the place for a _Local_ stop, to accept or discard; it never overwrites silently. A stop with no question offers **Suggest a question** instead (G2). A _Local_ question (`unverified`) has a line under it, "Written from Nyhavn. Check the answer, then save the stop.", and saving the stop clears `unverified`. Cancel with unsaved changes asks first. _Delete stop_ sits at the bottom and confirms. **No photo.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| C6  | Share           | Join code, QR, link `https://qualk.dk/play?code=K72QX`. The code is shown as `K72QX`. Settings: _Play as_ (Solo / Team / both), _Players per team_ (max, info only), and an optional free-text "When" line (e.g. "Sat 14:00") shown to players only. **No open/close schedule.** A live list shows the teams that have joined. Primary action: **Share invite** (system share sheet with a ready-made message and a picture; on Android the picture is a separate _Share as a picture_, because Android's share sheet takes text or a file, not both). **Open walk** is a separate button with a confirm, because opening cannot be undone and creators publish days ahead. The confirm asks how long the walk stays open: **Today** ("Everyone walks at the same time. Ends by itself after 12 hours.", the default) or **This week** ("Teams walk when it suits them. Ends by itself on Sun 29 Nov.", 7 days). The choice cannot be changed once the walk is open; the creator can still end it early. _Open walk_ checks the walk again (it may have been edited since publishing) and lists what blocks it, as Publish does. Once open, C6 is replaced by C7.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| C7  | Live monitor    | Map with each team's _last known_ position + leaderboard, in a sheet with the same three heights as C4. Teams not heard from for 2 minutes are dimmed and labelled "seen 6 min ago". An _Invite_ pill shows the join code for late-comers. An alerts strip shows "Way blocked" reports with _Skip stop for everyone_. _End walk_ is a secondary button, not the accent one, and its confirm says how many teams are still walking. When every team that started has finished or left, a banner offers _End walk & show results_ (not in a week-long walk, where more teams may still join). In a week-long walk the header shows "Open until Sun 29 Nov", and teams that have not walked today are listed under the leaderboard without a map pin.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| C8  | Team detail     | Read-only: stats and per-stop results.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| C9  | Results         | Podium, stats. Tapping a team opens C8. "Reuse walk" duplicates it as a new draft. "Share results" shares an image card.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| S1  | Settings        | Account, sign out, **Delete account and all data** (creators) or **Delete my data** (no account), privacy policy link, map data credit, app version. Each delete confirms with what is lost.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

### Participant

| ID  | Screen        | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0  | Join sheet    | Enter a 5-character code. A QR is scanned with the phone's own camera, which opens the link; there is no in-app scanner, so the app never asks for the camera. Input upper-cases, ignores spaces and submits on the fifth character. Also opened by tapping a `qualk.dk/play?code=…` link. Entering the code of a walk already joined on this phone resumes it instead of joining again.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| P1  | Join          | Walk summary with the time estimate and, when the last stop is more than 300 m from the start, "Ends 2.1 km from the start" (worked out from the pins, so it is right for hand-built walks too). A week-long walk that is open also shows "Open until Sun 29 Nov. Walk it when it suits you." **Solo / Team** choice (only if the creator allows both). Team name, prefilled with a suggested name (solo: "Your name"); a name another team already has is flagged before joining. Players on this phone. Location explainer ("…also with the phone in your pocket, after Start walk") + permission request; the button reads _Allow location & join_ only while permission is still needed, otherwise _Join_. **Notification permission is not asked here** (§11).                                                                                                                                                                                                                                                                                                                                                                                                             |
| P2  | Lobby         | If the walk isn't open yet: "Waiting for {creator} to open the walk" with a _Notify me when it opens_ row. When open: "Start walk" (a week-long walk adds "Open until Sun 29 Nov"; a team that joins it can start at once or come back later from Home). Shows head-to-start distance and other joined teams; team name and players can still be edited. Rule text uses the stop's real radius and has one safety line: "Watch the traffic, not the phone. The quiz waits for you." Nothing is uploaded about the player's position until _Start walk_.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| P3  | Walk to stop  | Distance + direction arrow + map. The arrow follows the compass; when the compass is unreliable it is replaced by a text bearing ("north-east"). The header card opens a **walk menu**: live standings, answers so far, the rules, _Leave walk_ (confirm: "You keep your 42 points. You can come back with the same code."). Leaving stops tracking at once (§4). The Weak GPS banner carries an _I'm at the stop_ action when G6 allows it. Reacts live to a stop being removed ("Anders removed stop 4. On to stop 5.") and to the walk ending (→ P6). Progress segments carry a ✓ / ✕ mark, not only a colour. Pocket mode (§9): buzz + notification on arrival, and the copy says the phone can stay in a pocket. **When pocket mode cannot buzz** (notifications refused, the background updates failed to start, or pocket mode switched off for a platform) **the screen is kept awake and the copy says "Keep QuizWalk open"**; it never promises a pocket buzz it cannot deliver. _Directions_ opens the stop in Apple / Google Maps for walking, and is shown only in pocket mode, since it backgrounds the app. "Simulate arrive" exists only in development builds. |
| P4  | Question      | Two steps. **Arrived:** "Stop 4 · Nyhavn", the hint if set, and a _Show question_ button. The 20 s bonus clock starts on that tap, not on arrival, so a team can gather round the phone first. **Question:** the clock is drawn as a draining bonus (+5 → +0) and at zero reads "No bonus. Take your time."; it never times out. The clock cannot be restarted: backing out, or killing and reopening the app, returns to the same question with the clock where it would have been. One tap answers. Feedback shows right/wrong with icon and text, points, explanation and source. Under it, a small _**Report question**_ link asks for a reason (wrong answer, offensive, confusing) and confirms with "Thanks. We'll check it." Each person can report a question once (§8). **No photo.**                                                                                                                                                                                                                                                                                                                                                                                 |
| P5  | Finish        | Score, correct, time, distance. "Review our answers". Stays reachable from Home (Playing) until the final results arrive. In a week-long walk it also shows **Standings so far** ("2nd of 5 teams so far. Final results on Sun 29 Nov.") and the share card, so a team that finishes on Tuesday is not left waiting until Sunday.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| P6  | Final results | In-app final leaderboard (arrives via push when the walk ends, by the creator or by itself) + _Share result card_ (image). The card's headline fits the result ("Fjord Kids came 3rd of 4", or "joint 2nd"), not only a win. If answers were still unsent when the walk ended, P6 says so (§4).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

### Shared

| ID  | Screen             | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | Welcome & sign-in  | See §2. First run shows two equal choices, _Join a walk_ and _Create a walk_, with "Friends join with a code – no account needed". The sign-in buttons appear only after _Create a walk_.                                                                                                                                                                                                                                                                                   |
| G2  | Add stop           | Long-press the map, search a place, or _**Add stop here**_ (my location, for building a walk while walking it). The new stop opens in C5, where _Suggest a question_ offers a question from the bank, or a _Local_ one when the stop is next to a documented place; or the creator writes their own. The new stop goes into the nearest leg and the sheet says where ("between 5 and 6"). Place search uses the platform's own geocoder via `expo-location` (no extra API). |
| G5  | Weak GPS & offline | Banners on P3, see §9.                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| G6  | Can't reach        | _I'm here_ (§4, no speed bonus; shown disabled with the reason when too far). _Skip_ (0 points) asks to confirm. _Way blocked_ reports and moves on in one step: "We told Anders. Carry on to stop 5. If the stop is removed for everyone, nobody loses points." A team is never left waiting for the creator.                                                                                                                                                              |

### Error and empty states

Invalid or expired code · walk already ended (read-only results) · location permission denied
(explain + open Settings) · **precise location switched off** (iOS "Precise Location", Android
"Approximate": stops can never unlock, so explain + open Settings) · stop removed or walk ended
while a team is walking (P3) · generation failed · no network during create/edit · first-run Home
(empty, with _Join with code_ and _New quiz walk_).

---

## 4. Game rules

**Walk lifecycle:** `draft → ready → open → ended`

| Status                         | Creator can                        | Participants can    |
| ------------------------------ | ---------------------------------- | ------------------- |
| draft                          | Edit everything                    | —                   |
| ready (published, code exists) | Edit everything                    | Join, wait in lobby |
| open                           | Skip a stop for everyone, end walk | Join, play          |
| ended                          | View results, reuse                | View results only   |

- A walk ends by itself **12 hours** after it is opened (checked every hour, so within the hour
  after that), or after **7 days** if the creator chose _This week_ on _Open walk_ (`openFor`). The
  choice is fixed at opening; the creator can end the walk earlier, not extend it.
- In a week-long walk, teams walk at different times. The rules are the same; ranking uses walk
  time, not time of day. A team that has finished sees the standings so far, and the final ranks are
  set when the walk ends. Nothing stops a finished team from telling a later one the answers; that
  is accepted for a walk shared among friends, a family or a class.
- **Order:** fixed, 1 → N. The next stop is revealed once the current one is answered or skipped.
- **Unlock:** distance ≤ effective radius, where `effectiveRadius = radius` if GPS accuracy ≤
  radius, else `min(accuracy, max(radius, 60))` (G5). Fixes with accuracy worse than 100 m are
  ignored for unlocking.
- **I'm here:** allowed when `distance − accuracy ≤ 150 m`, so a team with poor GPS that is
  plausibly at the stop is not stranded. The question opens with no speed bonus.
- **Skip:** 0 points, go straight on to the next stop.
- **Leaving:** a team that leaves before _Start walk_ is removed. A team that leaves after starting
  keeps its points, is ranked as unfinished, is no longer tracked, and no longer counts as "still
  walking". Entering the code again resumes at the next stop.
- **Way blocked:** recorded as a skip plus an alert to the creator. The team moves on at once.
- **Scoring:**
  - Correct: 10 points.
  - Speed bonus: `ceil(5 × secondsLeft / 20)` (0–5), measured from the tap on _Show question_ (P4)
    to the answer, not from arrival.
  - Wrong: 0.
  - Example: correct with 14 s left = 10 + 4.
- **Time** is measured with the phone's clock, so offline answers keep their true timing.
- **Skip for everyone:** the stop is removed from play. Any points already earned on it are voided
  for all teams, and scores are recalculated on the server.
- **Finished team:** all stops answered or skipped. When the walk ends, unfinished teams keep what
  they have.
- **Answers count only if they reach the server while the walk is open.** An answer given offline
  and still unsent when the walk ends is lost. This keeps final results final; it can only happen to
  a team that is both offline and still walking at the moment the walk ends, and the _End walk_
  confirm tells the creator how many teams are still walking.
- **Walk time** = the team's last answer minus its _Start walk_ tap, both from the same phone's
  clock. `finishedAt` is that last answer's time, not the moment it synced.
- **Ranking:** score ↓, then correct count ↓, then walk time ↑ (unfinished teams rank after finished
  teams with the same score). Teams equal on all three share a place ("2="). Ranks are not stored:
  once a walk has ended no score can change, and every phone ranks the same teams with the same
  shared code. Walk time, not time of day, because teams start when they arrive and a late start
  must not cost a place.
- **Time estimate** shown to creators and players ("about 55 min"): the walk's distance at 4.5 km/h
  plus 2 minutes per stop.
- **Distance** of a walk is Start → stop 1 → … → last stop. The way back to the start is not
  counted, because the game ends at the last stop. It is the routed distance while the route matches
  the pins, and straight lines between pins otherwise, labelled "as the crow flies" for the creator.
  A generated walk's last stop is back at the start (§8), so its distance is the whole loop.

---

## 5. Architecture

```
 Expo app (iOS + Android)
   ├─ Firestore SDK (React Native Firebase, offline cache on) ──► Firestore
   ├─ Callable functions ───────────────────────────────────► Cloud Functions ─┬─► OpenStreetMap Overpass
   │                                                                        ├─► Wikipedia / Wikidata
   │                                                                        ├─► OpenRouteService
   │                                                                        ├─► Gemini API (LLM)
   │                                                                        └─► Expo Push Service
   ├─ expo-location + task manager (foreground + background tracking)
   └─ Platform geocoder, Apple Maps place search (naming a generated walk's stops)

 qualk.dk ──► Firebase Hosting (static: landing, privacy, /play, .well-known)
```

**Repository layout** (npm workspaces):

```
app/          Expo app
functions/    Cloud Functions (bundled with esbuild so shared/ is included on deploy)
shared/       Types, game rules, geo and route helpers, callable contracts — used by app and functions
rules-tests/  firestore.rules tests against the emulator
hosting/      Static site for qualk.dk
content/      Seed question bank (JSON)
scripts/      Question bank, seeding and store-graphics tools
firestore.rules, firestore.indexes.json, firebase.json
design/       Design reference
docs/         This spec and the other docs
```

The app uses **development builds** (via EAS), not Expo Go, because background location and React
Native Firebase need native modules. More in [`architecture.md`](architecture.md).

---

## 6. Data model (Firestore)

```
users/{uid}                              // a participant's doc holds only `playing`
  displayName?, createdAt?, pushToken?
  playing?: walkId[]                     // walks joined on this phone, for Home's Playing section

joinCodes/{code}                         // 5 chars, alphabet without 0/O/1/I/L
  walkId, createdAt                      // deleted with the walk, or 30 days after it ended

walks/{walkId}
  ownerUid, ownerName, title, difficulty?
  categories?: string[]                  // generated walks: the chosen categories; missing or empty = Auto
  lang?: 'en'|'da'                       // the questions' language (screens stay English); missing = 'en'
  status: 'draft'|'ready'|'open'|'ended'
  joinCode?, modes: { solo: bool, team: bool }, maxPlayers, whenText?
  start: GeoPoint, startLabel, shape: 'loop'|'oneway'
  route: { polyline, distanceM, durationS, key? } | null   // key: routeKey of the pins it was made for
  distanceM                              // §4 Distance; on the walk so P1 can show it before joining
  openFor?: 'day'|'week'                 // set with openedAt; ends openedAt + 12 h or + 7 days
  stopCount, createdAt, updatedAt, openedAt?, endedAt?
  participantDataDeletedAt?              // set by `daily` when it purged the walk; `joinCode` is removed then

walks/{walkId}/stops/{stopId}
  order, location: GeoPoint, placeName, radiusM
  question, options: string[2..4], correctIndex, explanation, hint?
  source?: { title, url }, origin: 'ai'|'manual'
  bankQuestionId?                        // the question came from the bank (§8); its text is still copied here
  warnings: string[]                     // 'onWater', 'offPath', 'unverified'
  skippedForAll: bool

walks/{walkId}/teams/{uid}               // team id = the participant's uid (one phone per team)
  name, mode: 'solo'|'team', players, pushToken?
  colorIndex                             // picked at join: the least-used team colour so far
  joinedAt, startedAt?, leftAt?, lastSeenAt
  finishedAt?                            // written by functions only
  distanceWalkedM                        // written by app
  score, correctCount, stopsDone         // written by functions only

walks/{walkId}/teams/{uid}/answers/{stopId}   // doc id = stop id → max one answer per stop
  kind: 'answered'|'imHere'|'skipped', choiceIndex?
  openedAtClient, answeredAtClient, elapsedMs
  points?, correct?                      // written by functions only
  bankCounted?                           // functions: counted towards the bank question's stats

walks/{walkId}/positions/{uid}           // one doc per team, overwritten, not a history
  location: GeoPoint, accuracyM, at

walks/{walkId}/alerts/{alertId}
  teamUid, stopId, kind: 'blocked', createdAt, resolved

generationJobs/{jobId}                   // jobId = walkId
  ownerUid, walkId, status: 'running'|'done'|'failed'
  steps: ('naming'|'picking'|'writing')[], step, stepDetail[], error?
  createdAt, updatedAt                   // no question text, so Play it myself has no spoilers

questionBank/{questionId}                // functions only
  kind: 'trivia'|'place'
  lang: 'en'|'da'
  category, subcategory, difficulty: 'kids'|'mixed'|'expert'
  placeKey?                              // 'wikidata:Q12345' ('…:da' in Danish), place questions only
  question, correct, wrong: string[3], explanation, source?: { title, url }
  fact?: 'year'|'height'|'style'|'architect'  // place questions built from a Wikidata fact
  status: 'active'|'flagged'|'blocked'   // flagged: hidden until reviewed
  stats: { used, answered, correct, replaced, reports, reasons: { wrong, offensive, confusing } }
  model, checkModel, createdAt, rand     // rand: random picks with a range query
  reviewedAt?                            // set by the review script when a question is kept
  seedBatch?, batchFlagged?              // which bulk load it came from; flagged as a batch

places/{placeKey}                        // functions only; recorded even when no good question came out
  name, location: GeoPoint, generatedAt, questionCount, source?
  facts?                                 // how many of its questions came from Wikidata's facts
  writtenAt?                             // when the writer wrote from its article

questionReports/{reportId}               // 'bank_{questionId}_{uid}' or 'stop_{walkId}_{stopId}_{uid}'
  uid, reason: 'wrong'|'offensive'|'confusing', createdAt
  walkId, stopId                         // where it was reported
  questionId?                            // set when the stop's question came from the bank
  reviewedAt?, reviewNote?               // set by the review script when the report is closed

bankTopUps/{poolKey}                     // functions only: one top-up per English pool at a time
placeWrites/{placeKey}                   // functions only: one background write per place and language
bankMeta/{spend|topUps|placeWrites}      // functions only: LLM spend by source, today's top-ups and place writes
rateLimits/{uid}                         // functions only: recent calls per rate-limited callable
```

Positions live in their own collection so other teams can read the leaderboard without seeing where
anyone is.

`users/{uid}.playing` is written by the app on join and trimmed on _Leave walk_; `daily` takes a
walk off every list 30 days after it ends. It is what lets a player who closed the app get back into
their walk. It is not a history (§16). A team's colour is stored as `colorIndex` when it joins, so
two teams only share a colour once all eight are in use, and a team's colour never changes mid-walk.

A join code works for as long as its walk exists: it opens the join screen while the walk is `ready`
or `open`, and read-only results once it has ended. It is released when the walk is deleted or 30
days after it ended, and then reads as "invalid or expired".

---

## 7. Security rules

`firestore.rules`. Every bullet below has an allow and a deny test against the Firestore emulator
(`rules-tests/`), run in CI.

A walk's id is unguessable and is only handed out through its join code, so **holding the id is what
makes someone a guest of that walk**. Rules do not check for a team document before letting a guest
read the walk: the join screen has to show the walk before the team exists, and anyone with the code
could create a team in one write anyway.

- `users/{uid}`: read/write by that user only.
- `joinCodes/{code}`: `get` for any signed-in user, no `list`, writes by functions only.
- `walks/{w}`:
  - **create** by a signed-in, non-anonymous user, with `ownerUid == auth.uid` and
    `status == 'draft'`;
  - **update** by the owner while `draft`/`ready`, never touching `ownerUid`, `status`, `joinCode`,
    `openFor`, `openedAt` or `endedAt`. Publishing and opening go through callables (§8), so a
    client cannot skip their checks;
  - the owner's one status write: `open → ended`, setting `endedAt` to the server time;
  - **delete** by the owner while `draft`. Anything published is deleted by `deleteWalk`;
  - **get** by the owner always, and by any signed-in user unless it is a `draft`; **list** only
    one's own (`ownerUid == auth.uid`).
- `stops`: owner writes while `draft`/`ready`; while `open`, only `skippedForAll` may change, and
  only to `true`. Read by the owner, and by any signed-in user unless the walk is a `draft`.
- `teams/{uid}`:
  - **create** by `auth.uid == uid` if the walk is `ready`/`open` and the chosen mode is allowed,
    with `score`, `correctCount` and `stopsDone` all 0 and no `startedAt`, `finishedAt` or `leftAt`;
  - **update** by that uid, limited to
    `name, players, pushToken, startedAt, leftAt, lastSeenAt, distanceWalkedM`. `startedAt` can be
    set once, only while the walk is `open`, and never changed;
  - **delete** by that uid while `startedAt` is unset (leaving the lobby);
  - **read** by any signed-in user (the leaderboard; it holds no location).
- `answers/{stopId}`: **create once** by the team uid, only while the walk is `open` and the team
  has started; `stopId` must exist; client fields only; no update or delete. Read by the team and
  the owner.
- `positions/{uid}`: write by that uid while the walk is `open`; read by that uid and the walk
  owner.
- `alerts`: create by a team of that walk with `teamUid == auth.uid`; read/update by the owner.
- `generationJobs`: read by owner (a job that doesn't exist yet can be read, so C3 can wait for it),
  list by owner, write by functions only.
- `questionBank`, `places`: no client access. Functions pick the questions and copy them into stops.
  The functions' own `bankTopUps`, `placeWrites`, `bankMeta` and `rateLimits` have no client access
  either.
- `questionReports`: **create** by a team of the walk with `uid == auth.uid` and `createdAt` the
  server time, under the id built from the question (or walk and stop) and the uid, so each person
  reports a question once. A bank question can only be reported as it is on that stop (`questionId`
  equals the stop's `bankQuestionId`). No client read, update or delete.

**App Check.** The app sends App Check tokens (App Attest on iOS, Play Integrity on Android) to
Firestore and the callables. Enforcing it is what stops a script from guessing join codes.
Enforcement is set per Firebase service for every app at once, so it waits until both platforms
attest: callables first (`ENFORCE_APP_CHECK` in `functions/.env`), then Firestore once its metrics
are clean. Where it stands and how to turn it on: [`operations.md`](operations.md).

Deleting data and the 30-day purge run in functions (`deleteMyData`, `deleteAccount`, `daily`, §8),
so no rule allows a started team to remove its answers, position or alerts.

---

## 8. Cloud Functions

| Function              | Type              | Purpose                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `routeForView`        | callable          | C2's _Refresh_: four points → a walking loop fitted to the view, with stop positions and the spacing check (below). Writes nothing. 30 per creator per hour.                                                                                                                                                                                                                                               |
| `generateWalk`        | callable          | C2's _Next_: names the stops, picks questions, builds _Local_ fact questions for new places, titles and writes the walk (below). 20 per creator per day.                                                                                                                                                                                                                                                   |
| `swapQuestion`        | callable          | C5's _Swap question_ and _Suggest a question_: another question for one stop, as a proposal to accept or discard. 120 per creator per hour.                                                                                                                                                                                                                                                                |
| `reroute`             | callable          | After edits: route the pins along walkable paths, write route + distance and the _Off path_ / _on water_ warnings. Pins are not moved. 60 per creator per hour.                                                                                                                                                                                                                                            |
| `publishWalk`         | callable          | Validate (≥1 stop; every stop has a question, 2–4 non-empty answers and a correct one), recompute `stopCount` and `distanceM`, allocate join code, `draft → ready`.                                                                                                                                                                                                                                        |
| `openWalk`            | callable          | Validate again (a `ready` walk can still be edited), set `openFor`, `openedAt`, `ready → open`.                                                                                                                                                                                                                                                                                                            |
| `deleteWalk`          | callable          | Delete a walk that is not `open`, with its stops, teams, answers, positions, alerts and join code.                                                                                                                                                                                                                                                                                                         |
| `duplicateWalk`       | callable          | "Reuse walk" → new draft.                                                                                                                                                                                                                                                                                                                                                                                  |
| `deleteAccount`       | callable          | S1 _Delete account and all data_: the user's walks recursively, open ones included, with their join codes and generation jobs; their participant data in other walks (as `deleteMyData`); `rateLimits/{uid}`; `users/{uid}`; and last the Auth user, so a failure part-way can be retried. On iOS, an Apple user confirms with Apple once more first, so the app can revoke the Sign in with Apple token.  |
| `deleteMyData`        | callable          | S1 _Delete my data_, anonymous users included: this uid's teams with their answers, positions, alerts and question reports in every walk that can still hold them (ready, open, ended in the last 60 days, or on `playing`), then `playing` and `pushToken`. A team removed from an open walk drops out of the standings; if it was the last one walking, the creator gets "Everyone has finished".        |
| `onAnswerCreated`     | Firestore trigger | Score the answer, update team totals, add to the bank question's `answered`/`correct` counts when the stop has a `bankQuestionId`, set `finishedAt` (from the last answer's client time, §4). When no team is still walking (every team that started has finished or left), push "Everyone has finished" to the creator. In a week-long walk, push "Fjord Kids finished: 96 points" for each team instead. |
| `onTeamUpdated`       | Firestore trigger | A started team setting `leftAt` may leave nobody walking: the same "Everyone has finished" check as `onAnswerCreated`. Every other team write returns at once.                                                                                                                                                                                                                                             |
| `onStopUpdated`       | Firestore trigger | `skippedForAll` → recalculate all team scores.                                                                                                                                                                                                                                                                                                                                                             |
| `onWalkStatusChanged` | Firestore trigger | `open` → push "Walk is open" to joined teams. `ended` (by the creator or by `hourly`) → push "Final results". Nothing is frozen or copied: ranks are derived (§4).                                                                                                                                                                                                                                         |
| `onAlertCreated`      | Firestore trigger | Push to creator: "Fjord Kids: way to stop 4 is blocked".                                                                                                                                                                                                                                                                                                                                                   |
| `onQuestionReported`  | Firestore trigger | Update the reported question's counts and status (below).                                                                                                                                                                                                                                                                                                                                                  |
| `onStopWritten`       | Firestore trigger | A creator swapping a bank question in counts as `used`; swapping it out, editing it (the app drops `bankQuestionId`) or deleting its stop counts as `replaced`. Writes by functions don't count.                                                                                                                                                                                                           |
| `topUpQuestions`      | Firestore trigger | Runs on a `bankTopUps/{poolKey}` lock: adds 20–25 questions to one English bank pool (below). At most one per pool at a time, a 6-hour cooldown per pool, and at most 20 a day.                                                                                                                                                                                                                            |
| `writePlaceQuestions` | Firestore trigger | Runs on a `placeWrites/{placeKey}` lock: writes about 5 questions for one new place from its Wikipedia article, after the walk that found it (below). At most one per place at a time and 100 a day.                                                                                                                                                                                                       |
| `hourly`              | scheduled         | Auto-end walks past their end time (`openedAt` + 12 h or + 7 days, by `openFor`). Hourly, so a "12-hour" walk ends within 13 hours.                                                                                                                                                                                                                                                                        |
| `daily`               | scheduled         | 04:00 Copenhagen time. Delete participant data (teams, answers, positions, alerts) and the join code 30 days after `endedAt`; take the walk off `playing` lists; set `participantDataDeletedAt` so the next run skips it. The walk and its stops stay with the creator. A join code is deleted only while it still points at the walk.                                                                     |

API keys live in **Secret Manager** via Functions secrets (`GEMINI_API_KEY`, `ORS_API_KEY`), never
in the app or the repo. The fill script reads the same Gemini key with the Firebase CLI.

### Generated walks

How and why: [`generation.md`](generation.md).

**Refresh (`routeForView`).** No tokens are spent.

1. The phone takes the usable map area (the screen minus the sheet, the header and the safe areas)
   and shrinks it by 18%. The midpoints of its edges are the four points: the start at the bottom,
   one at each side and one at the top.
2. ORS `foot-walking` routes the loop start → side → top → other side → start. A point too far from
   any path is moved towards the start and tried again. If the route leaves the view, the shape is
   shrunk and routed once more.
3. N stops are spaced evenly along the route, at length × _i_ / N, so the last stop is back at the
   start.
4. The route is refused if it is shorter than N × 150 m, so that unlock circles don't overlap. The
   phone checks the straight-line estimate first and disables Refresh. If the real route is too
   short, the previous route stays and C2 says "Couldn't fit 8 stops here. Zoom out a little."

A second Refresh on the same view moves the three far points a little to give a different route.

**Next (`generateWalk`).**

1. Naming. The creator's phone looks up each stop while the creator is still on the map after
   Refresh: the street from the phone's own geocoder, and on iPhone the landmarks from Apple Maps'
   place search (Android has no free equivalent). It sends these with the call, and the server adds
   Wikipedia's documented places (GeoSearch), which also give the _Local_ candidates. Each stop
   moves to a named landmark within about 50 m of the path where there is one (a statue, castle,
   museum or park). Otherwise it takes its street name. When the phone sends nothing (every lookup
   failed, or an older build), the server asks Overpass instead, waiting at most 8 s with Wikipedia
   asked at the same time.
2. Trivia questions come from the bank. A _Local_ stop (and, under Auto, any stop next to a
   documented place) uses the stored questions of its nearest Wikidata place. A place no walk has
   used gets questions from its Wikidata facts at once (the year it dates from or opened, its
   architect, style or height, built from patterns without a model). Unless that gave it two or
   more, about 5 more are written in the background after the walk, only from its Wikipedia extract,
   then fact-checked, so the next walk has them. Auto uses _Local_ at up to half the stops, so the
   walk still mixes categories; _Local_ with other categories gets its share of the stops; _Local_
   alone gets every stop that has a place, and trivia from Auto's categories elsewhere. At most 4
   new places per walk go to the writer. _Local_ questions carry the `unverified` warning, so C4
   asks the creator to check them.
3. The title is "{Category} walk from {start}", or "Quiz walk from {start}" for Auto or several
   categories. The creator can change it in C4.

**Question bank.**

- The categories, and subcategories that creators never see, are typed code in `shared/`: History,
  Geography, Science, Nature & animals, Space, Sport, Music, Film & TV, Food & drink, Art & books,
  Words & language, Local. Auto mixes categories that suit the difficulty. Danish has History,
  Geography, Nature and Words & language (`LANG_CATEGORIES`).
- The bank is filled ahead of time for every category, subcategory and difficulty: from the seed
  bank's JSON files in `content/question-bank/`, imported with `scripts/import-question-bank.ts`,
  and by `scripts/fill-bank.ts`, which has Gemini write 20–25 questions per call under a spending
  cap. `topUpQuestions` adds more to an English pool in the background when a creator has fewer than
  about twice a walk's worth of unused questions left in it. The prompt includes the pool's existing
  correct answers, so new questions don't repeat them.
- A second model fact-checks every Gemini-written question, and a failure is dropped, not rewritten.
  Only facts that stay true are allowed (no "current" office holders or records). Each question
  records its models and date.
- Picking leaves out questions the creator has used before, picks at random within the pool, spreads
  a walk over subcategories, and shuffles the correct and wrong answers.

**Reports and blocking.** Google Play's policy on AI-generated content requires in-app reporting.
Apple's guideline 1.2 covers questions that creators write themselves.

- One _offensive_ report hides a question until it has been reviewed. A few _wrong answer_ reports
  (3), 5 _confusing_ ones, or an unusual share of correct answers (under 10% once 10 teams have
  answered) flags it. A creator replacing, editing or deleting a bank question counts against it,
  and flags it once that has happened in at least 5 walks and half the walks it was in. A flagged
  question is not picked until it is reviewed (`scripts/review-bank.ts`).
- A blocked question is never picked again, and the top-up refills its pool. Review is a script or
  the Firestore console: `scripts/review-bank.ts list-reports` lists open reports, bank and
  creator-written, by question with each reason's count; `keep`, `block` and `close-reports` close
  them, and `remove-walk` removes a walk with everything in it. A report on a creator-written
  question changes nothing by itself. Every report is logged ("Report on a … question"), and a
  log-based alert emails the operator ([`operations.md`](operations.md)).
- Stops copy the question text and keep the `bankQuestionId`, so a block never changes a walk in
  progress. The counts are totals with no personal data, so they are kept when answers are deleted.

Model IDs are configuration, not code: `GEMINI_WRITER_MODEL` (a fast model writes) and
`GEMINI_CHECKER_MODEL` (a different, stronger one checks) in `functions/.env`, read by the functions
and the fill script. Their prices must be in `functions/src/llm/pricing.ts`.

---

## 9. Location, background and offline

**Tracking**

- **Foreground:** `expo-location` watch, high accuracy.
- **Background ("pocket mode"):** started on _Start walk_ while the app is on screen, stopped when
  the team finishes or leaves or the walk ends.
  - **iOS:** "When In Use" permission, `location` background mode, blue status indicator. The
    background location task (`startLocationUpdatesAsync` + `expo-task-manager`).
  - **Android:** "While using the app" permission, a foreground service of type `location` with a
    persistent notification ("Guiding you to stop 4"). expo-location's background session, which
    keeps an ordinary position watch running and lets it change accuracy in the background.
  - **No "Always" permission is requested on either platform.** Both mechanisms start with the
    foreground permission alone, because they start while the app is on screen. Geofencing and
    expo-location's `LocationUpdatesHandle` need "Always" on iOS and are not used.
  - **One switch** (`POCKET_ENGINE` in `app/src/location/tuning.ts`) picks the mechanism per
    platform: the above, Android's background task instead (same permission, but Android will not
    let it change accuracy in the background, so it stays on high accuracy), or `off` for screen-on
    play.
  - **Pocket mode needs notifications.** Without them it cannot buzz, so it does not run: P3 falls
    back to screen-on play (below). The same happens if the updates fail to start.
- **Arrival:** each background fix is checked with the same unlock rule as on screen (§4). On
  unlock, with the app not on P3, a local notification with a buzz: "You're at stop 4". Tapping it
  opens P4. On screen, P3 opens P4 itself. Once per stop.
- **Battery:** balanced accuracy and a 10 m distance filter between stops; high accuracy within 300
  m of the stop, back to balanced beyond 400 m so the GPS does not flip at the line. On screen, high
  accuracy throughout. Tracking stops when the team finishes, the walk ends, or the player leaves.
  The numbers are named constants in `app/src/location/tuning.ts`.
- **Screen-on play** (whenever pocket mode cannot buzz): unlocking only works while the app is on
  screen, so P3 keeps the screen awake (`expo-keep-awake`) and says so.

**Uploads**

- `positions/{uid}` is written only between _Start walk_ and the team finishing or leaving, at most
  every 30 s and only after moving ≥ 20 m. The lobby's distance-to-start is computed on the phone
  and not uploaded.
- `distanceWalkedM` is computed on the phone (fixes with accuracy > 30 m, segments < 5 m and jumps
  faster than 25 km/h are ignored).

**Offline**

- Joining reads all stops, so the whole quiz is in Firestore's offline cache.
- Answers written offline queue automatically and sync later.
- Banners (G5): _Weak GPS_ when accuracy > stop radius; _Offline_ with the count of unsynced
  answers.
- Map tiles are not stored offline. The distance and arrow view works without them.
- Creating and editing walks requires a connection.

---

## 10. Maps

- `react-native-maps`, because the creator's screens are built on dragging pins and `expo-maps`'
  Apple Maps markers cannot be dragged. iOS: Apple Maps (no key). Android: Google Maps SDK (free for
  mobile; key restricted to the app's package and signing certificates).
- Draggable markers in C4 and _Move pin_; dropping a pin reroutes once the pins settle (§3 C4).
- Route drawn as a polyline from ORS.
- Attribution "© OpenStreetMap contributors · openrouteservice" shown over the map in C2 and C4, and
  in Settings. On iOS, Apple Maps' logo and Legal link are lifted above each map's sheet.

---

## 11. Notifications

| Who                | When                                                                                                                          |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Participants       | Walk opened · final results ready                                                                                             |
| Creator            | Way-blocked alert · all teams finished ("End the walk to publish the results") · in a week-long walk, each team that finishes |
| Local, participant | Arrived at stop                                                                                                               |

Permission is asked where its use is obvious, never as a second system prompt straight after
location at P1:

- **Participants:** in the lobby (P2). Before the walk opens, the _Notify me when it opens_ row
  asks. Once it is open, _Start walk_ asks "Buzz you at each stop?" ("Then your phone can stay in
  your pocket on the way. You'll also hear when the results are in."). In a build with pocket mode
  switched off it asks "Hear when the results are in?" instead.
- **Creators:** on the first _Open walk_, with "So you hear when a team is stuck or everyone has
  finished".
- **Tokens** are saved for each new team, and for the creator at each _Open walk_, whenever
  notifications are already allowed, without asking again.
- **Tapping a notification** opens what it is about: the question (arrival), the lobby (walk open),
  the results (final results), or the live monitor (blocked way, everyone finished, a team
  finished).

A refusal is respected and never blocks play: the lobby and P3 update live while the app is open.

"All teams finished" is not optional. Final results only appear when the creator ends the walk, so
the creator has to be told when that makes sense.

---

## 12. Hosting — qualk.dk

All files live in `hosting/` and deploy with the rest of the project.

| Path                                      | Content                                                                                                                 |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `/`                                       | What QuizWalk is and how it works, with screenshots, and how to join the Android test                                   |
| `/privacy`                                | The privacy policy (§13); linked from S1 and the landing page                                                           |
| `/play?code=XXXXX`                        | Opens the app if installed. Otherwise shows the code + App Store / Google Play buttons.                                 |
| `/.well-known/apple-app-site-association` | appID `3JMZLMZVTS.com.lmunck.Qualk`, path `/play*`. Served as `application/json`.                                       |
| `/.well-known/assetlinks.json`            | `com.lmunck.qualk` + the SHA-256 fingerprints of its signing keys (EAS's upload key and Google Play's app-signing keys) |

CI validates both `.well-known` files.

---

## 13. Privacy and compliance

| Data                                         | Why                                | Who sees it                    | Kept                                                                                                                |
| -------------------------------------------- | ---------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Creator Apple/Google ID, display name        | Sign in, show "Anders invited you" | Players of their walks         | Until account deletion                                                                                              |
| Walks, stops, questions                      | Core content                       | Creator; players of that walk  | Until the creator deletes them                                                                                      |
| Participant anonymous ID, team name, players | Playing                            | Creator + players of that walk | 30 days after walk ends                                                                                             |
| Participant location (last known only)       | Monitor map, distance walked       | Creator of that walk only      | 30 days after walk ends                                                                                             |
| Answers and timing                           | Scoring                            | Creator; own team              | 30 days after walk ends                                                                                             |
| Push token                                   | Notifications                      | Nobody (system)                | With the team/user record                                                                                           |
| Way-blocked alerts                           | Tell the creator                   | Creator of that walk           | 30 days after walk ends                                                                                             |
| Question reports (uid, reason)               | Hide bad questions                 | Nobody (functions)             | Until _Delete my data_ or account deletion; the counts they leave on a bank question have no personal data and stay |
| `playing` list                               | Way back into a walk               | That user                      | Each walk taken off 30 days after it ends                                                                           |
| Rate-limit times                             | Fair use of generation             | Nobody (functions)             | A day at most; deleted with the account                                                                             |

- Location is only collected **during an active walk**. When a creator builds a walk, the app can
  also place the Start pin and stops at the creator's location (_Build it myself_, _Add stop here_),
  and C2's map opens there; only the pins they keep are saved, as part of the walk.
- Participant locations never leave Firebase. ORS only receives the route's points and stop
  coordinates; Overpass and Wikipedia receive coordinates along a route; Gemini only receives
  categories, difficulty and place information. All of these are called from functions, never from
  the phone. The creator's phone sends the pins and a generated walk's stops to its own map service
  (the platform geocoder, and Apple Maps' place search on iPhone) to name them.
- **In-app deletion:** creators: S1 "Delete account and all data". Participants: "Delete my data" in
  S1 (removes their teams/answers/positions, alerts, reports and `playing`; shown only to someone
  without an account, since account deletion covers it for creators).
- A team in the lobby of a walk that is never opened is not covered by the 30-day rule (there is no
  `endedAt`); it goes when the creator deletes the walk or the player deletes their data.
- No ads, no analytics SDKs, no tracking. This is declared accordingly in Apple privacy labels and
  the Play Data safety form.
- Not aimed at children as account holders. Children play as part of a team on an adult's phone. The
  app is not in Apple's Kids category.
- App review notes explain why background location is used: "unlocks questions at stops while the
  phone is in a pocket".

---

## 14. Design system

| Token                                               | Value                                                                                                                            |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Accent                                              | `#1F6F4A` (pressed `#14502F`)                                                                                                    |
| Ink / secondary / muted                             | `#16211B` / `#4A5A50` / `#5F6E65`                                                                                                |
| Background / surface                                | `#F4F6F1` / `#FFFFFF`                                                                                                            |
| Border (cards, dividers)                            | `#C9D2C4`                                                                                                                        |
| Control border (inputs, radios, unselected answers) | `#7A8C82`                                                                                                                        |
| Success fill                                        | `#E2F0E7`                                                                                                                        |
| Error / error text / error fill                     | `#B4471B` / `#93391A` / `#FBF1EB`                                                                                                |
| Team colours                                        | `#1D4ED8` blue, `#9F1239` rose, `#0F766E` teal, `#6B21A8` purple, `#0369A1` sky, `#701A75` plum, `#475569` slate, `#0E7490` cyan |
| Type                                                | Space Grotesk 500/700 (headings, numbers; tabular figures for clocks and scores) · Inter 400/500/600 (body)                      |
| Touch targets                                       | ≥ 48 pt                                                                                                                          |

The tokens are in `app/src/theme/tokens.ts`. The rules behind them:

- **Contrast.** Muted text `#5F6E65` is 4.94:1 on the background (WCAG AA for small text). `#C9D2C4`
  is too faint for the outline of something to tap or type in, least of all in sunlight, so controls
  use `#7A8C82` (3.56:1 on white, 3.27:1 on the background).
- **Team colours** never use the error orange (also the warning pin) or the ink (also the start
  pin). Each gives white initials ≥ 4.5:1 and is none of the accent, error or ink colours. The eight
  stay apart under simulated red-green colour blindness, but several are close cousins (blue, sky,
  cyan), so colour is never the only cue: a team marker always carries its initials.
- **Touch targets** are 48 pt, back buttons, steppers and pills included.
- **Text size.** Nothing a player needs while walking (P3, P4) is set below 15 pt. Elsewhere 13 pt
  is the floor.
- **Layouts scroll.** With larger text sizes every screen scrolls rather than clips, and bottom
  buttons stay pinned. Body text grows as far as the system lets it (about 3× at the largest
  accessibility size); titles grow at most 1.8–2.8× and button labels 2×, as iOS's own Title styles
  do, so a title never fills the screen. At the largest sizes, side-by-side choices and buttons go
  one under the other, and the map screens (C2, P3) keep their sheets or cards to part of the screen
  and scroll inside them, so the map stays usable.
- **Destructive actions** (End walk, Delete, Skip, New route) are never the accent-coloured button
  and always confirm.
- **Haptics:** a buzz on arrival, and distinct taps for right and wrong.

Accessibility: Dynamic Type / font scaling, screen-reader labels on all controls, right/wrong
feedback shown with text and icon (not only colour). Nothing depends on a drag or a long-press
alone: stops can be reordered with _Move up_ / _Move down_, added with _Add stop here_ or search,
and placed with the crosshair. The view that sets a generated route (C2) is zoomed and turned by
pinch and twist; its start can also be set with search or _My location_. Light mode only (§16).

---

## 15. Running costs (about 50 walks a month, about 10 teams each)

| Item                            | Expected                                                                                                                                                                                            |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Firestore, Functions, Hosting   | Within free quotas                                                                                                                                                                                  |
| LLM (Gemini API)                | Top-ups (at most 20 a day, a few cents each) and _Local_ questions for new places (about a cent a place): under $5 a month. Prices, with their dated changes, are in `functions/src/llm/pricing.ts` |
| OpenRouteService                | Free plan (2,000 routes a day). A Refresh is 1–2 routes, limited to 30 per creator per hour                                                                                                         |
| Overpass, Wikipedia, Wikidata   | Free public services. Wikipedia and Wikidata on every generated walk; Overpass only for reroute's water check and when the phone sends no names                                                     |
| Maps (Apple, Google mobile SDK) | Free                                                                                                                                                                                                |
| Expo EAS                        | Free tier (limited monthly builds); paid plan optional                                                                                                                                              |
| Apple Developer / Google Play   | $99 a year / $25 once                                                                                                                                                                               |

A Google Cloud budget alert is set at **$10 a month**.

---

## 16. Not built

These are out of scope. A new idea either replaces something above or joins this list.

- Teams on several phones
- Scheduled opening, countdowns, open/close windows
- Creator moving stops during a live walk
- Messaging (message all / message team)
- Photos per stop
- Web play, App Clip, Android Instant
- Staggered team starts, free stop order, alternative scoring
- Question types other than 2–4-option multiple choice
- Screens in languages other than English; quiz languages other than English and Danish
- Offline map tiles
- Public walk discovery / "walks near me"
- A participant's history across walks
- Carrying a join code through an app-store install (a new player types the 5 characters once)
- Moving a team to another phone mid-walk
- An in-app QR scanner (the phone's camera opens the link)
- Choosing a walk's end date, or extending an open walk
- Dark mode
- Anti-cheat beyond server-side scoring
- Analytics
- Free-text quiz topics (categories only)
- One-way generated walks (hand-built walks can still end anywhere)
- An admin screen for reported questions (a script or the Firestore console)
- Over-the-air updates (a change reaches phones with a new build)

---

## 17. Risks

| Risk                                                                                               | Mitigation                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public Overpass servers are often busy, and say they are meant for human-operated tools            | Generated walks don't need them: the phone names the stops (§8 Next, step 1). Where Overpass is still used it is waited for at most 8 s (6 s for the water check), and Wikipedia stands in. A paid or self-hosted Overpass if usage grows |
| Thin OSM/Wikipedia coverage outside cities                                                         | Only affects _Local_ questions: stops come from the route, and Auto uses trivia where there is no documented place                                                                                                                        |
| ORS free plan: commercial use not explicitly stated; the endpoint can move                         | Routing sits behind one module (`functions/src/routing/router.ts`); revisit before any commercial use (self-host or a paid alternative)                                                                                                   |
| App review friction for background location                                                        | Clear permission copy, "When In Use" only, review notes                                                                                                                                                                                   |
| iOS can end a backgrounded app under memory pressure; some Android makers kill foreground services | Without notifications, or if updates fail to start, P3 falls back to screen-on play. `POCKET_ENGINE` switches a platform to the other engine or to screen-on play                                                                         |
| An answer given offline is lost if the walk ends before it syncs                                   | Accepted (§4). The creator sees how many teams are still walking before ending; the player is told on P6                                                                                                                                  |
| Questions written from a Wikipedia article in another language                                     | Only _Local_ questions. Fact-check pass; the creator reviews them in C4 before publishing                                                                                                                                                 |
| A wrong or offensive AI-written question reaches players                                           | Fact-checked before it enters the bank; _Report question_ on P4; automatic hiding and flagging; a blocked question is never picked again                                                                                                  |
| GPS in dense streets                                                                               | Default radius 40 m, automatic widening, "I'm here" fallback                                                                                                                                                                              |
| Join codes can be guessed by a script while App Check is not enforced                              | Codes only open walks that are ready, open or recently ended, and walks hold no personal data beyond team names; enforcing App Check closes it (§7)                                                                                       |
