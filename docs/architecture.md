# Architecture

How QuizWalk is put together. [`spec.md`](spec.md) says **what** the app does; this document says
**how** the code does it and which constraints shape it. How a walk is generated is in
[`generation.md`](generation.md).

![The app talks to Firestore directly for everything that must work offline, and to Cloud Functions for anything that must be authoritative or needs a secret key](images/architecture.svg)

## Overview

- **One Expo app** (React Native, TypeScript, Expo SDK 58, Expo Router) for iOS and Android, built
  as development builds with EAS because it needs native modules (React Native Firebase, background
  location).
- **Firebase** project `qualk-a173e` in `europe-west1`: Firestore, Auth, Cloud Functions (2nd gen),
  Hosting and App Check.
- **`shared/`** holds the rules both sides must agree on: unlocking, scoring, ranking, distances,
  publish checks, route geometry, the question-bank rules and the callable contracts. It is pure
  TypeScript with unit tests, imported by the app and bundled into the functions by esbuild.
- **Outside services** (OpenRouteService, Overpass, Wikipedia, Wikidata, Gemini, Expo Push) are
  called only from Cloud Functions, so their keys stay in Secret Manager.

## App structure

```
app/src/
  app/              Expo Router routes only: no Firestore imports, no business logic
  data/             The only code that talks to Firestore and the callables
  auth/             AuthProvider and the sign-in methods
  location/         Position watching, arrival, compass, pocket mode and its tuning
  features/         Screen parts with behaviour (dialogs, the walk menu, pin dragging, reroute)
  components/       Presentational, reusable; no data access
  lib/              Small platform helpers: push, storage, network state, routes, feedback
  theme/            tokens.ts, the design tokens of spec §14
  tasks.ts          TaskManager.defineTask calls, imported first by app/_layout.tsx
app/modules/
  qualk-heading/    Android: compass heading from the fused rotation-vector sensor
  qualk-places/     iOS: landmarks near a point from Apple Maps (MKLocalPointsOfInterestRequest)
```

**The enforced boundary:** nothing under `src/app/` or `src/components/` may import
`@react-native-firebase/*`. Screens get data from `src/data/` hooks. An ESLint
`no-restricted-imports` rule enforces it, because this is the boundary that decays first.

**Business rules live in `shared/`**, with tests: `canUnlock`, `canUseImHere`, `scoreAnswer`,
`recomputeTeamTotals`, `rankTeams`, `compareTeams`, `everyoneFinished`, `walkEndsAtMs`,
`walkDistanceM`, `estimateWalkMinutes`, `walkProblems`, and the route and bank helpers. There is no
scoring, ranking, radius or distance arithmetic in the app or the functions outside `shared/`. If a
rule is needed and missing, it goes into `shared/` with a test.

### Routes

```
src/app/
  _layout.tsx                  AuthProvider, fonts, anonymous sign-in gate, notification taps
  welcome.tsx                  G1 first run: Join a walk / Create a walk
  sign-in.tsx                  G1 sign-in and the name step
  index.tsx                    C1 Home: Playing first, then the creator's walks
  settings.tsx                 S1
  join.tsx                     P0 join sheet (modal)
  play/index.tsx               https://qualk.dk/play?code=… lands here and goes to join.tsx
  create.tsx                   C2 choice, and Build it myself (title)
  generate.tsx                 C2 Generate for me: the map screen
  walk/[walkId]/
    generating.tsx             C3
    route.tsx                  C4 route builder
    stop/[stopId].tsx          C5 edit stop (Swap / Suggest a question)
    preview.tsx                C4 Preview: P4's question view over local state, nothing written
    share.tsx                  C6 share and Open walk
    monitor.tsx                C7 live monitor
    team/[teamId].tsx          C8 team detail
    results.tsx                C9 results
  play/[walkId]/
    index.tsx                  P1 join this walk
    lobby.tsx                  P2 lobby
    stop.tsx                   P3 walk to stop + walk menu
    question.tsx               P4 Arrived, then Question
    answers.tsx                Review our answers
    finish.tsx                 P5 finish
    results.tsx                P6 final results
```

Typed routes are off, so CI can typecheck without a running dev server.

## Data access

`src/data/` exposes live reads as hooks over Firestore `onSnapshot` (`useWalk`, `useStops`,
`useTeams`, `useAnswers`, `usePositions`, `useAlerts`, `useMyWalks`, `useGenerationJob`, …) and
writes as plain functions (`createDraft`, `updateStop`, `joinWalk`, `submitAnswer`, `reportBlocked`,
`reportQuestion`, …). Hooks return `{ data, loading, error }` (plus `fromCache`, which the
leaderboard shows). Callables are wrapped in `data/callables.ts`.

**No React Query, Redux or Zustand.** Firestore's native SDK is already a local cache with a
realtime feed. A second cache would duplicate it, and the two would disagree offline. Local UI state
stays in `useState`.

Types come from `@qualk/shared`. The converter in `data/hooks.ts` is the only code that knows
Firestore `GeoPoint`s: it turns them into plain `{ latitude, longitude }` objects, because a
`GeoPoint` keeps its coordinates in getters that object spreads and native map views don't see.

## Offline

Firestore persistence is on (the native SDK's default) and the app works with it:

- **The whole walk is in the cache before the walk starts.** The lobby (P2) reads every stop, so P3
  and P4 need no network. The bonus clock uses the phone's clock.
- **Player writes are never awaited.** Answers, positions, alerts and reports are written to
  Firestore and queued by the SDK when offline; the UI treats a queued write as done, because it is.
  Scoring catches up when the phone reconnects.
- **The leaderboard** is the one thing that visibly needs the network, and P5 says so rather than
  spinning. "Offline" banners use the phone's network state, not Firestore's cache flag.
- **An answer still queued when the walk ends** is rejected by the rules when it syncs (spec §4).
  The SDK then rolls the local write back, so the app listens for that rejection and P6 shows "2
  answers didn't reach us before the walk ended" instead of letting them vanish.
- **Creating and editing** need a connection for the callables (publish, open, generate, reroute),
  but the editor's own writes are offline-first like the player's.

## Sign-in

Everyone is signed in anonymously at first launch, before anything else: the root layout waits for
it, because rules allow a join-code `get` only to a signed-in user. Participants never go further.

A creator signing in with Apple or Google **links** the credential to the anonymous user
(`linkWithCredential`), so anything they joined as a participant survives. If linking fails with
`credential-already-in-use`, the app signs in with that credential instead and the anonymous data is
orphaned, with a one-line explanation. **Except when the anonymous user has a walk in progress**
(`playing` holds a walk that is `ready` or `open`): then sign-in is refused with "Finish or leave
your walk first", because orphaning the team would throw a player out mid-walk.

- **Apple** (iOS only) returns the name and email only on the first sign-in, so
  `users/{uid}.displayName` is written at that moment. Apple can also withhold it, so the first
  sign-in always ends on _Your name, as players see it_, prefilled with the first name.
  `walks.ownerName` is copied from it when a walk is created, published or opened.
- **Google** (both platforms) uses `react-native-nitro-google-signin`, which uses Android's
  Credential Manager. On iPhone the web client ID is passed explicitly, because Firebase's iOS
  config file does not carry it.
- **Email** signs in only to accounts made in the Firebase console (for app review). The app has no
  sign-up or password reset.

`AuthProvider` in `src/auth/` owns `{ user, isCreator, loading }`. `isCreator` means the user has a
non-anonymous provider; it is not a role in the database. Emulator builds offer _Sign in as test
creator_ instead, because the Auth emulator cannot do Apple or Google.

## Who writes what

Three categories, and nothing moves between them casually.

**Written by the client, directly to Firestore.** These must work with no network, so they can never
be callables:

- `teams/{uid}` create (with zeroed totals and a `colorIndex`), updates to
  `name, players, pushToken, startedAt, leftAt, lastSeenAt, distanceWalkedM`, and delete before
  _Start walk_
- `users/{uid}.playing`: written with the join, trimmed on _Leave walk_
- `answers/{stopId}` create, once, client fields only
- `positions/{uid}` overwrite
- `alerts/{id}` and `questionReports/{id}` create
- `walks/{id}` and `stops/{id}` edits by the owner while `draft`/`ready`. Every batch that adds,
  removes, moves or reorders a stop also writes the walk's `stopCount` and `distanceM`
- the owner's `open → ended`

**Written only by Cloud Functions.** Rules reject these from clients:

- `teams/{uid}.score, correctCount, stopsDone, finishedAt`
- `answers/{stopId}.points, correct`
- `walks/{id}.status` (except `open → ended`), `joinCode`, `openFor`, `openedAt`
- everything in `joinCodes`, `generationJobs`, `questionBank`, `places` and the functions'
  bookkeeping collections

**Callables**, only where validation or allocation must be authoritative or a secret key is needed:
`publishWalk`, `openWalk`, `deleteWalk`, `duplicateWalk`, `deleteMyData`, `deleteAccount`,
`routeForView`, `generateWalk`, `swapQuestion`, `reroute` (spec §8). Publish checks are one pure
function, `walkProblems(walk, stops)`, used by `publishWalk`, `openWalk` and C4's list of what
blocks publishing, so the app and the server cannot disagree. `openWalk` is a callable because a
`ready` walk can still be edited, so a client write could open a walk that no longer passes the
publish checks.

Nothing runs when a walk ends: ranks are derived on each phone with `rankTeams`, and rules stop new
answers, so there is nothing to freeze. `onWalkStatusChanged` only sends the pushes.

## Scoring

**The phone's clock is trusted, within limits.** Answer time is measured with the phone's clock so
offline answers keep their true timing (spec §4), so `elapsedMs` cannot be verified. The server
therefore:

1. checks `elapsedMs` against `answeredAtClient − openedAtClient`, and if they differ by more than 2
   s, scores with no speed bonus rather than rejecting the answer;
2. clamps it to the 20 s bonus window (both steps are `trustedElapsedMs`);
3. recomputes points with `scoreAnswer` from the stop's `correctIndex`. The client's own
   `points`/`correct` are never read.

The worst a cheating client achieves is a full speed bonus on a correct answer. That is an
acceptable trade for offline play in a friendly walking game.

**Totals are derived, not incremented.** `onAnswerCreated` reads all of the team's answers and all
stops in a transaction and derives `score`, `correctCount`, `stopsDone` and `finishedAt` from
scratch with `recomputeTeamTotals(answers, stops)`. A walk has at most 12 stops, so the cost is
irrelevant, and it buys three things: retries are safe, _Skip for everyone_ (`onStopUpdated`) reuses
the same code path, and a totals bug can be fixed by rewriting one answer document.

**Ranks are never stored.** Every phone sorts the teams it reads with `compareTeams`; a walk has at
most a few dozen teams, so the leaderboard needs no index.

## Playing a walk

Internally everything is addressed by `walkId`. A join **code** appears only at the entry points,
the link `https://qualk.dk/play?code=K72QX` and the P0 sheet. Both resolve it through
`joinCodes/{code}` (`get` only, no `list`) and then navigate to `play/[walkId]`.

- **The current stop is derived from the team's answers**, not from local state, so killing the app
  mid-walk loses nothing. The way back in is Home's Playing section (`users/{uid}.playing`), or the
  same code again: `join.tsx` finds the existing `teams/{auth.uid}` and resumes, clearing `leftAt`
  if the team had left.
- _**Leave walk**_ before _Start walk_ deletes the team. After it, it sets `leftAt`, stops tracking
  and removes the walk from `playing`; the team keeps its score.
- **The bonus clock starts on _Show question_.** `openedAtClient` is taken at that tap and saved to
  AsyncStorage under `walkId/stopId`, and `question.tsx` reads it back, so backing out or restarting
  the app resumes the same clock. The Arrived step before it exists so a team sharing one phone can
  gather before the 20 seconds run, and it is where the hint is shown.
- **A link on first launch** skips the welcome screen and sign-in entirely.

## Location

All watching goes through `src/location/`:

- **One shared watch** (`position.ts`) on screen, `Accuracy.High` (Balanced is "within one hundred
  metres", useless against a 25–60 m radius). P3, the map and the position uploader never start two.
- **`useArrival(stop)`** (`arrival.ts`) returns `{ distanceM, accuracyM, unlocked, canImHere }` from
  `canUnlock` and `canUseImHere`.
- **`useHeading()`** (`compass.ts`) returns the bearing to the target and whether it is reliable, so
  P3 can swap the arrow for a text bearing. The iPhone's heading comes from Core Location. Android's
  comes from the fused rotation-vector sensor through `app/modules/qualk-heading`, because
  expo-location's Android heading uses the raw magnetometer, which jumps. Readings are smoothed in
  `shared/src/compass.ts`: 300 ms on the iPhone, 60 ms on Android at about 30 readings a second, so
  the arrow keeps up when the phone lies flat and turns with the hand.
- **Uploads** (`tracking.ts`): `positions/{uid}` after _Start walk_ only, at most every 30 s and
  after moving 20 m; distance walked at most once a minute, counting only fixes better than 30 m and
  ignoring segments under 5 m or faster than 25 km/h (GPS jumps).
- **Can't reach it** (G6): _I'm here_ uses `canUseImHere` (`distance − accuracy ≤ 150 m`), _Skip_
  writes a `skipped` answer, _Way blocked_ writes a `skipped` answer and an alert in one step.

## Pocket mode

After _Start walk_, the walk goes on with the screen off or another app open: the phone eases the
GPS off between stops and buzzes with a local notification at the stop. Tapping it opens the
question. It runs on "When In Use" location only.

**Two engines behind one switch**, `POCKET_ENGINE` in `app/src/location/tuning.ts`:

| Engine    | Where              | How                                                                                                                                                                                                                   |
| --------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `task`    | iOS (default)      | expo-location's background location task (`startLocationUpdatesAsync`). A `CLLocationManager` with background updates, the blue status-bar indicator, on "When In Use", because it starts while the app is on screen. |
| `session` | Android (default)  | expo-location's background session: a `location` foreground service ("Guiding you to stop 4") that keeps an ordinary position watch running, which can change accuracy at any time.                                   |
| `task`    | Android (fallback) | The same foreground-service task as iOS. Android refuses to change a task's settings in the background without "Allow all the time", so it stays on high accuracy all walk.                                           |
| `off`     | either             | Screen-on play: P3 keeps the screen awake and says "Keep QuizWalk open".                                                                                                                                              |

Geofencing and expo-location's `LocationUpdatesHandle` are not used: both need "Always" on iOS.

**Rules it keeps:**

- **No buzz, no pocket promise.** Pocket mode needs notifications. If they are refused, or the
  updates fail to start, P3 keeps the screen on, says "Keep QuizWalk open" and hides _Directions_.
  This is checked again whenever the app comes back to the screen, so allowing notifications
  mid-walk switches pocket mode on.
- **On screen, P3 opens the question itself.** The arrival notification is posted only when QuizWalk
  is in the background or on another screen, once per stop.
- **The notification opens P4, and _Next stop_ goes back to P3**, because P3 is what points pocket
  mode at the next stop.
- **It stops** when the team finishes (P5), leaves, when the walk ends (P6), and at launch if an
  earlier run left it registered. Swiping QuizWalk away ends it too.
- _**Directions**_ (walking directions in Apple or Google Maps, `directionsUrl`) is offered only in
  pocket mode, since it sends QuizWalk to the background.
- Development builds log `[pocket]` lines (distance, accuracy, step changes, arrival) to Metro.

**Battery knobs**, all in `tuning.ts`:

| Knob                     | Default                               | Effect                                                                                |
| ------------------------ | ------------------------------------- | ------------------------------------------------------------------------------------- |
| `POCKET_ENGINE`          | iOS `task`, Android `session`         | Which pocket mode runs, or `off` for screen-on play                                   |
| `NEAR_STOP_M`            | 300 m                                 | Where high accuracy starts. Larger: earlier GPS warm-up, more battery                 |
| `FAR_AGAIN_M`            | 400 m                                 | Where it eases off again. The gap above `NEAR_STOP_M` stops it flipping at the line   |
| `POCKET_STEPS.far`       | Balanced, 10 m filter, 10 s (Android) | Between stops. iOS Balanced is about 100 m (Wi-Fi and cell); Android's is block level |
| `POCKET_STEPS.near`      | High, 5 m filter, 3 s (Android)       | Close to a stop, where unlocking needs a 25–60 m radius                               |
| `POCKET_STEPS.*.profile` | `default` far, `fitness` near         | The same two steps for the Android `session` engine                                   |
| `ANDROID_TASK_STEP`      | `near`                                | The one setting the Android `task` engine keeps all walk                              |
| `FOREGROUND_WATCH`       | High, 2 m, 2 s                        | On screen only; stops by itself in the background                                     |

The stepping itself is `pocketAccuracyStep` in `shared/src/pocket.ts`; with no usable distance it
chooses high accuracy rather than giving up.

## Notifications

- **Push** goes through `expo-notifications` and the Expo Push Service. Tokens are saved on
  `teams/{uid}.pushToken` for each new team and on `users/{uid}.pushToken` at each _Open walk_,
  whenever notifications are already allowed, so a player who allowed them on an earlier walk is not
  asked again (spec §11). Android needs the FCM V1 key uploaded to Expo; EAS holds the APNs key for
  iOS.
- **The functions send them** (`functions/src/push.ts`): walk open and final results to teams
  (`onWalkStatusChanged`), way blocked to the creator (`onAlertCreated`), and "Everyone has
  finished" or each finished team in a week-long walk (`onAnswerCreated`, `onTeamUpdated`).
- **Tapping one** opens the screen it is about (`app/src/lib/push.ts` and `lib/routes.ts`).
- **The arrival buzz** is a local notification from pocket mode, not a push.

## App Check

The app sends App Check tokens to Firestore and the callables (`app/src/data/firebase.ts`): App
Attest (with DeviceCheck fallback) on iOS and Play Integrity on Android in store builds; the debug
provider in development builds, and in test builds made with `EXPO_PUBLIC_APP_CHECK_PROVIDER=debug`.
The callables enforce it when `ENFORCE_APP_CHECK=true` in `functions/.env` (never on the emulator);
Firestore enforcement is a console switch. Because both switches apply to every app in the project
at once, enforcement waits until both platforms attest. Where it stands and how to turn it on:
[`operations.md`](operations.md).

## Deleting data

Deletion runs in functions, not through the rules: a started team cannot delete its answers,
position or alerts (that is what stops a team wiping a bad answer mid-walk), and a callable can
delete everything at once, also in walks the phone no longer lists.

- **`deleteMyData`** (players, anonymous included). A team's id is the player's uid, but Firestore
  cannot query a collection group by document id, so it checks every walk that is ready or open,
  every walk that ended in the last 60 days (twice the retention, in case `daily` missed some days),
  and the walks on the player's `playing` list: three single-field queries, no index. It removes the
  teams with their answers, positions, alerts and question reports, then `playing` and `pushToken`.
  A team removed from an open walk counts as leaving, so the standings update and the creator may
  get "Everyone has finished". The anonymous account itself stays: with its data gone, the uid says
  nothing about anyone, and the phone can join the next walk at once.
- **`deleteAccount`** (creators). The account's walks recursively, open ones included (ending them
  first would send "Final results" about a walk that is about to vanish), with join codes and
  generation jobs; then everything `deleteMyData` removes; `rateLimits/{uid}`; `users/{uid}`; and
  the Auth user last, so every step can run again if one fails. On iPhone, Apple's sheet shows once
  more so the app can revoke the Sign in with Apple token (`revokeToken` needs a fresh authorization
  code). If the revoke fails, the deletion still goes ahead: deleting someone's data never depends
  on Apple.
- **`daily`** (04:00 Copenhagen). 30 days after a walk ends: its teams, answers, positions and
  alerts go, the walk leaves every `playing` list (a phone that never opens QuizWalk again would
  otherwise keep it), and the join code is released only while it still points at the walk, so a
  code reused by a newer walk is never deleted by the old one. The walk, its stops and its questions
  stay with the creator; `updatedAt` is left alone so the walk doesn't jump to the top of Home.
  `participantDataDeletedAt` is written last, so a run that stops part-way is finished by the next
  one. Walks are read 100 at a time and deletes go through a BulkWriter.
- **On the phone**, after either deletion: pocket mode stops, question clocks and refused answers
  are forgotten, and the app goes back to Home. Account deletion signs out and starts a fresh
  anonymous user.

## Security rules and indexes

`firestore.rules` implements spec §7, including the parts whose screens are creator-only. Every
bullet there has an allow and a deny test in `rules-tests/firestore.test.ts`; the deny cases are the
point (a participant writing `score`, a creator editing a stop while `open`, a second answer for one
stop, a stranger reading `positions`, an owner writing `status: 'ready'` or a `joinCode`, a team
created with a score, `startedAt` rewritten, an answer after the walk ended, a stranger reading a
draft). `rules-tests/privacy.test.ts` pins down that clients cannot do the deletion work themselves.

Indexes (`firestore.indexes.json`): `walks` on `ownerUid` + `updatedAt` for Home, the `questionBank`
pick index (language, pool, status, `rand`), and the `generationJobs` query for walks being
generated. The leaderboard is not indexed (see Scoring).

## Native build

| Need                                  | Choice                                                              | Why                                                                                         |
| ------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Firestore, Auth, Functions, App Check | `@react-native-firebase/*` (modular API only)                       | Offline persistence and background work need the native SDK                                 |
| Maps                                  | `react-native-maps`                                                 | `expo-maps`' Apple Maps markers cannot be dragged, and the editor is built on dragging pins |
| Apple sign-in                         | `expo-apple-authentication`                                         | iOS only                                                                                    |
| Google sign-in                        | `react-native-nitro-google-signin`                                  | Uses Android's Credential Manager without a paid tier                                       |
| Location                              | `expo-location` + `expo-task-manager`                               | Foreground watch, background task and background session                                    |
| Notifications                         | `expo-notifications`                                                | Push and the arrival buzz                                                                   |
| Local storage                         | `@react-native-async-storage/async-storage`                         | The bonus clock's `openedAtClient`, refused answers, first-run state                        |
| Share cards, QR                       | `react-native-view-shot`, `expo-sharing`, `react-native-qrcode-svg` | Result, standings and invite pictures; the join QR                                          |
| Screen awake                          | `expo-keep-awake`                                                   | Screen-on play                                                                              |
| Quiz language                         | `expo-localization`                                                 | A new walk starts in the phone's language when there are questions in it                    |

There is no in-app QR scanner, so the app never asks for the camera. Haptics use React Native's own
`Vibration`.

**Build constraints** (these break the build, not the style):

- **iOS frameworks must be `dynamic`** (`expo-build-properties`). React Native Firebase is SPM-only,
  SPM needs dynamic frameworks, and Firebase and Google sign-in must use the same dependency
  manager.
- `@react-native-firebase/app` comes **first** in `plugins`.
- New Architecture on, Android `minSdkVersion` 24.
- **Only the modular Firebase API**: there is no `firebase.firestore()`.
- Do not set nitro's `enableSceneSupport`: Expo SDK 58 has the UIKit scene lifecycle on already.
- Android keep rules for WorkManager's Room database in `app.config.ts`: R8 in AGP 9 otherwise
  removes the constructor that Room creates by reflection, and the app crashes at launch.
- Unused permissions from Expo's template are listed in `blockedPermissions`, and
  `ACCESS_BACKGROUND_LOCATION` is never requested.
- `ios/` and `android/` are generated (Continuous Native Generation): native behaviour goes in
  `app.config.ts` and config plugins, never in hand-edited native folders.

A first build of each platform takes 30–45 minutes on EAS; later ones reuse the cache. Every native
module is already in, so most changes are JavaScript only. How to build and run:
[`development.md`](development.md).
