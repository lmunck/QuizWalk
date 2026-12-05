# User testing guide

Written 2026-11-25 with the M1 build (playing and making walks, plus the live monitor from M2).
Two ways to run it: on the Mac's iPhone simulator against local Firebase emulators (works
today, no accounts), and on your phones against the real Firebase project (needs the one-time
setup in part 2).

---

## 1. On the Mac, today (simulator + emulators)

Everything below runs locally. Nothing touches the real Firebase project.

```bash
npm install
```

```bash
npm run build -w functions && npx firebase emulators:start --only auth,firestore,functions --project demo-qualk
```

In a second terminal:

```bash
cd app && QUALK_EMULATORS=1 npx expo run:ios
```

The first `run:ios` compiles the native app (15–25 minutes); after that `cd app && QUALK_EMULATORS=1 npx expo start --dev-client` is enough. On this Mac, port 8081 was taken, so use `--port 8082` if Metro complains.

A seeded walk to play, in a third terminal (prints a join code):

```bash
node scripts/seed-walk.mjs --status open
```

Useful extras:

| Command | What it does |
|---|---|
| `xcrun simctl location booted set 55.67985,12.59060` | Puts the simulator at the seeded walk's start (Nyhavn) |
| `node scripts/seed-walk.mjs --at <lat>,<lng> --stops 6 --status ready` | A walk around any point, waiting to be opened |
| `node scripts/seed-walk.mjs --code <CODE> --status ended` | Ends that walk (players see final results) |
| `node scripts/seed-walk.mjs --code <CODE> --team "Harbour Hawks" --answered 2 --blocked` | A pretend team on the walk, for trying the live monitor alone |

For *Generate for me* (M4), before starting the emulators: put the real routing and writing
keys where the functions emulator reads them, without printing them, and load the question bank
once the emulators run. Keep real use small: a Refresh is one routing call, and a walk with a
*Local* stop can spend Gemini tokens.

```bash
for n in ORS_API_KEY GEMINI_API_KEY; do printf '%s=%s\n' $n "$(npx firebase functions:secrets:access $n --project qualk-a173e)"; done > functions/.secret.local
npx tsx scripts/import-question-bank.ts
```

`functions/.secret.local` is git-ignored; delete it when you are done.

In the simulator build:

- **Sign in as test creator** replaces Apple and Google (the Auth emulator accepts a test
  account; real sign-in needs the real config).
- **Simulate arrive** on the walk screen stands you at the stop.
- **A simulated walk**, for pocket mode: `xcrun simctl location booted start --speed=5 55.67985,12.59060 55.68615,12.59060`
  walks the phone north at 5 m/s. Send QuizWalk to the background (Home) and watch Metro's
  `[pocket]` lines; the arrival notification appears as a banner.
- **After restarting the emulators**, the simulator still holds the old anonymous user and joining
  says "You're offline". `xcrun simctl keychain booted reset`, then open the app again.
- The Android emulator works too, after `adb reverse tcp:9099 tcp:9099`, the same for `8080` and
  `5001`, then `QUALK_EMULATORS=1 npx expo run:android` (needs Android Studio, not installed on
  this Mac).

---

## 2. On your phones (one-time setup)

The app switches from the emulators to the real project as soon as both Firebase config files
are in `app/` (see `app/app.config.ts`). The steps, in order. **I** marks steps I can run for you
from here once you say yes; **You** marks steps that need your consoles.

**Status, updated 2026-12-05**

| Step | Status |
|---|---|
| A. Register the apps | Done. Both config files are committed. |
| B. Android SHA-1 | Done on 2026-11-27: the EAS keystore's SHA-1 is on the Firebase Android app, which created the Android sign-in client; both config files refreshed. No new build needed for Google sign-in |
| C. Maps key for Android | Done: the key is in EAS for `development`, `preview` and `production` builds (checked 2026-12-04). It is the Firebase Android key, with *Maps SDK for Android* among its APIs. Play's signing SHA-1s were added to its Android restriction on 2026-12-05, for the copy installed from Play (`store/google-play.md` §6) |
| D. Deploy | Done: rules, indexes and all nine functions, plus a cleanup policy for old function images |
| E. App Check | Decided: enforcement off for the test period, deployed |
| F. Builds | Latest: `preview` builds with Danish questions (*Questions in* on C2) and pins that drag without a tap first, made 2026-12-01 from `f4c3ba7`: [iPhone](https://expo.dev/accounts/lmunck/projects/qualk/builds/212f4905-8045-4cec-b112-3c9dd7c5b143) and [Android](https://expo.dev/accounts/lmunck/projects/qualk/builds/0e6b88e0-3fa9-4c6b-873c-70aa36c99d79). Before them, `preview` builds with phone-side naming, Wikidata fact questions and the warm-up call, made 2026-11-30: [iPhone](https://expo.dev/accounts/lmunck/projects/qualk/builds/28ef629f-9ce0-4895-9b26-8551f5eea44e) and [Android](https://expo.dev/accounts/lmunck/projects/qualk/builds/93e8f1bd-f6f9-4af0-a17c-ab5ea96ef8eb). Before them, `preview` builds with pocket mode and *Directions* (M3), started 2026-11-27: [Android](https://expo.dev/accounts/lmunck/projects/qualk/builds/b1c74371-eb31-4e72-b422-63e51c3ab631) and [iPhone](https://expo.dev/accounts/lmunck/projects/qualk/builds/d51266f8-56f9-4033-94a1-9e490a459ae0). Before them, both with the share cards: [Android](https://expo.dev/accounts/lmunck/projects/qualk/builds/882f7185-a4cf-4d74-aa69-b55f54b50fd3) (2026-11-27, with the fix for the launch crash below) and [iPhone](https://expo.dev/accounts/lmunck/projects/qualk/builds/622c962b-b8db-4f0b-a37d-03f47e77ec39) (commit `e96705c`). The Android build from 26 Nov closed at launch: AGP 9's R8 removed the constructor of WorkManager's database, which Room creates by reflection; the keep rules are in `app/app.config.ts`. Android needed Kotlin 2.4.0 for Firebase Auth 25; the iPhone needed your one interactive build, which also set up the Apple push key. The `development` builds from M0 predate Firebase and need building again |

**Your phone tests.** A walk on the iPhone and one on the Android phone both worked as expected
(your report, 2026-12-05). The first round, on the iPhone around 29 November, found two pin
problems in C4: a pin wouldn't drag right after *Generate for me*, and the finger hid the pin while
dragging. It also asked for Danish questions. All three came in the 1 December builds. On
2 December you reported the Android build "works perfectly", including pin dragging and a Danish
walk. On 5 December the copy installed from Play's internal test (1.0.0, versionCode 2) loaded
its maps and signed in with Google (`store/google-play.md` §6).

Anonymous, Apple and Google sign-in were already enabled in the project's Authentication
settings. A smoke test against the live project passed: anonymous sign-in, join-code lookup,
rules refusing an anonymous walk, and the functions answering with App Check off.

### A. Register the apps in Firebase — I (or you)

```bash
sh scripts/firebase-apps.sh
```

This registers `com.lmunck.Qualk` (iOS) and `com.lmunck.qualk` (Android) in `qualk-a173e` and
writes `app/GoogleService-Info.plist` and `app/google-services.json`. They hold no secrets and are
committed.

If Firebase answers "Requested entity already exists" for the iPhone app, an app with that bundle
ID was removed from the project less than 30 days ago and still holds the ID. Restore it under
**Project settings → Your apps → Removed apps**, or with the Firebase Management API's
`iosApps.undelete`; then run the script again. (That happened on 2026-11-26: the removed
"QuizWalkiOS" app was restored and renamed "QuizWalk iOS".)

### B. Android signing fingerprint for Google sign-in — You

1. Open [expo.dev](https://expo.dev) → project **qualk** → **Credentials** → **Android** →
   `com.lmunck.qualk` → the keystore. Copy the **SHA-1** fingerprint (it looks like
   `AA:BB:CC:…`, 20 pairs).
2. Run, pasting it in:

   ```bash
   SHA1=AA:BB:… sh scripts/firebase-apps.sh
   ```

   That adds it to the Firebase Android app and downloads a `google-services.json` that now
   carries the Google sign-in client.

Without this, Google sign-in on Android fails with "developer error"; everything else works.

### C. Google Maps key for Android — You

The iPhone uses Apple Maps and needs nothing. Android uses Google Maps:

1. [Google Cloud console](https://console.cloud.google.com/) → project **qualk-a173e** →
   **APIs & Services → Library** → enable **Maps SDK for Android**.
2. **APIs & Services → Credentials → Create credentials → API key**. Under **Application
   restrictions** choose **Android apps** and add package `com.lmunck.qualk` with the SHA-1 from
   step B. Under **API restrictions** pick **Maps SDK for Android**.
3. Store it in EAS so builds get it:

   ```bash
   cd app && npx eas-cli@latest env:create --name GOOGLE_MAPS_ANDROID_API_KEY --value <key> --environment development --environment preview --environment production --visibility sensitive
   ```

Without the key the Android app still works; the maps show a placeholder.

### D. Deploy rules, indexes and functions — I (or you)

```bash
npx firebase deploy --only firestore:rules,firestore:indexes,functions --project qualk-a173e
```

The first functions deploy enables a few Google Cloud APIs (Cloud Functions, Cloud Build,
Artifact Registry, Eventarc, Cloud Run, Cloud Scheduler) and takes 5–10 minutes. On the Blaze
plan this stays inside the free quotas at test volumes. On a project's first deploy the four
Firestore-triggered functions can fail with "Permission denied while using the Eventarc Service
Agent"; Google's permissions take a few minutes to spread, and deploying again fixes it.

### E. App Check for the test period — You decide

The functions enforce App Check (spec §8), which needs App Attest on iPhone and Play Integrity
on Android. Play Integrity needs the app in the Play Console, which is still an open task
(spec §18). Two ways through the test period:

- **Chosen on 2026-11-26 for the first tests:** `ENFORCE_APP_CHECK=false` in `functions/.env`,
  deployed (step D). Test builds use the App Check debug provider, so nothing breaks, and
  enforcement goes back on once Play Integrity exists. Firestore itself is not App Check
  enforced until M5 in any case.
- **Keep enforcement on:** in the Firebase console → **App Check** → each app → **Manage debug
  tokens** → add a token (any UUID). Put the same UUID in `app/.env.local` as
  `EXPO_PUBLIC_APP_CHECK_DEBUG_TOKEN=<uuid>` for dev builds, and as an EAS environment variable
  for preview builds.

### F. Build and install — I (or you)

Two kinds of build:

| Profile | For | Install |
|---|---|---|
| `development` | You, with the Mac's dev server (fast changes) | As in M0 |
| `preview` | Testers: standalone, no dev server | iPhone: link from EAS (only registered UDIDs). Android: APK link |

```bash
cd app && npx eas-cli@latest build --profile preview --platform all
```

**The first iPhone build after M0 needs you at the keyboard.** The ad hoc provisioning profile
from M0 was made before the app used Sign in with Apple and push notifications, so a
non-interactive build fails with "Provisioning profile … doesn't include the Sign In with Apple
capability". Run the build yourself, in a terminal, once:

```bash
cd app && npx eas-cli@latest build --profile preview --platform ios
```

Answer **Yes** to logging in to your Apple account, then type your Apple ID, password and the
two-factor code. EAS turns on the two capabilities for `com.lmunck.Qualk` and makes a new profile;
answer **Yes** if it asks to replace the old one. If it offers to set up push notifications,
**Yes** lets the test try push as well. Later builds, including the `development` one, work
without you. (Done on 2026-11-26: both capabilities on, profile regenerated, push key
assigned.)

Each takes 30–45 minutes the first time. Every native module the plan needs is already in, so
later changes are JavaScript only: the development build keeps working with the dev server,
and testers' `preview` builds are made again to pick up a new version (over-the-air updates
are not set up).

**Installing the Android preview build** (first Android phone):

1. Open the build link from EAS on the Android phone (or scan the QR on the build page).
2. Tap **Download**, then open the `.apk` from the notification.
3. Android asks to allow installs from this source (Chrome or Files): tap **Settings**, switch
   on **Allow from this source**, go back, tap **Install**.
4. Open QuizWalk. Allow location **While using the app**, and keep **Precise** on.

**Adding a tester's iPhone** needs its UDID in the provisioning profile:
`npx eas-cli@latest device:create`, send them the link, then rebuild the iOS preview.

### G. Join links

`https://qualk.dk/play?code=…` opens the app directly on Android builds signed with the EAS key
(its SHA-256 is already in `hosting/.well-known/assetlinks.json`) and on iOS builds with the
associated domain. On a phone without the app it shows the code on the web page.

---

## 3. What to ask testers to do

Hand over a code, say nothing else, and watch. Note every hesitation.

**Players (two phones, one walk):**

1. Join with the code (and once by tapping the link).
2. Pick team or solo, name the team, allow location.
3. Wait in the lobby until the walk opens; tap Start walk.
4. Walk to each stop. When the question opens, gather round, tap Show question, answer.
   With notifications allowed, put the phone in a pocket between stops: it buzzes at the stop,
   and the notification opens the question. Try *Directions* once.
5. At one stop, open **Can't reach it** and try **I'm here** or **Skip**.
6. Put one phone in airplane mode for a stop, answer, switch back. Does the score catch up?
7. Force-quit the app mid-walk, reopen, continue from Home.
8. Finish, look at the standings, wait for the final results, and share the result card.

**Creator:**

1. Create a walk by hand with 3–5 stops: long-press the map, search a place, or Add stop here.
2. Write questions; try Preview; publish; share the invite.
3. Open the walk (Today), watch the monitor, end the walk, read the results and share them.

**Write down:** stops that unlocked early, late or never (and the GPS accuracy the walk screen
showed), how far from the stop a pocketed phone buzzed (or that it did not), anything that read
wrongly, battery use over the walk, and anything the tester asked about.

---

## 4. Known limits in this build

| Limit | Why | When |
|---|---|---|
| Builds from before 27 Nov keep the screen on while walking; no buzz in a pocket | Pocket mode came in M3 (spec §9) | Builds from 27 Nov |
| Pocket mode was first checked on the simulator only | Since then you have walked with both phones, and everything worked as expected (your report, 2026-12-05) | Done |
| Pocket mode needs notifications allowed; without them the screen stays on and P3 says "Keep QuizWalk open" | A phone in a pocket can only buzz through a notification | — |
| Routes are straight lines between pins, "as the crow flies" | Walking routes need the OpenRouteService key | M4 |
| No AI-generated walks | M4 | M4 |
| Pushes untested on real phones; Android gets none yet | Android needs the FCM V1 key uploaded to Expo (`m2-m3-delivery.md`, step 6) | Your step |
| Builds from 26 Nov share results as text | The image share cards (results, standings so far, invite picture) came after those builds, and there are no over-the-air updates | Next build |
| On Android, *Share invite* sends the message and link without the picture; the picture is *Share as a picture* on the Share screen | Android's share sheet takes text or a file, not both. iOS sends all three together | — |
| No account deletion or privacy page | M5 | M5 |
| Reorder stops with Move up / Move down only (no drag handle yet) | Kept simple and accessible for the first test | Later |
