# Development

How to build QuizWalk, run it against local emulators or the live project, and test it with people.
How the code is put together is in [`architecture.md`](architecture.md); deploying and running the
live service is in [`operations.md`](operations.md).

## Prerequisites

- **Node 22** (`.nvmrc`) and npm. The repo is npm workspaces: `app`, `functions`, `shared`,
  `rules-tests`.
- **Java 21 or newer** for the Firestore emulator (rules tests, functions tests, local runs).
- **Xcode** for the iOS simulator and local iOS builds; **Android Studio** for the Android emulator.
- An **Expo account** with access to the project `@lmunck/qualk` for EAS builds. Local runs need no
  accounts.

## Checks

From the repo root:

```bash
npm install
```

```bash
npm run format:check && npm run typecheck && npm run lint && npm test
```

```bash
npm run test:rules && npm run test:functions
```

```bash
npm run validate:hosting
```

`test:rules` runs `rules-tests/` against the Firestore emulator; `test:functions` runs the
functions' `*.emulator.test.ts` files the same way. `validate:hosting` checks the `.well-known` link
files against the app's identifiers. CI (`.github/workflows/ci.yml`) runs all of these and bundles
the app for both platforms on every pull request.

## Running locally against the emulators

Nothing here touches the live project. Until both Firebase config files are in `app/`, or when
`QUALK_EMULATORS=1` is set, the app uses the demo config in `app/firebase/emulator/` and talks to
the local emulators (`app/app.config.ts`).

Start the emulators:

```bash
npm run build -w functions && npx firebase emulators:start --only auth,firestore,functions --project demo-qualk
```

In a second terminal, build and start the app on the iOS simulator:

```bash
cd app && QUALK_EMULATORS=1 npx expo run:ios
```

The first `run:ios` compiles the native app (15–25 minutes). After that, starting Metro is enough:

```bash
cd app && QUALK_EMULATORS=1 npx expo start --dev-client
```

Add `--port 8082` if something else holds port 8081.

A walk to play, in a third terminal (it prints a join code):

```bash
node scripts/seed-walk.mjs --status open
```

| Command                                                                                  | What it does                                                  |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `xcrun simctl location booted set 55.67985,12.59060`                                     | Puts the simulator at the seeded walk's start (Nyhavn)        |
| `node scripts/seed-walk.mjs --at <lat>,<lng> --stops 6 --status ready`                   | A walk around any point, waiting to be opened                 |
| `node scripts/seed-walk.mjs --code <CODE> --status ended`                                | Ends that walk (players see the final results)                |
| `node scripts/seed-walk.mjs --code <CODE> --team "Harbour Hawks" --answered 2 --blocked` | A pretend team on the walk, for trying the live monitor alone |

The script's header lists every option.

### Generated walks locally

_Generate for me_ needs the real routing and question-writing keys and a question bank in the
emulator. Before starting the emulators, put the keys where the functions emulator reads them,
without printing them:

```bash
for n in ORS_API_KEY GEMINI_API_KEY; do printf '%s=%s\n' $n "$(npx firebase functions:secrets:access $n --project qualk-a173e)"; done > functions/.secret.local
```

Once the emulators run, load the seed bank:

```bash
npx tsx scripts/import-question-bank.ts
```

`functions/.secret.local` is git-ignored; delete it when you are done. A Refresh is one routing
call, and a walk past a new documented place can spend Gemini tokens, so keep local use small.

### Simulator tips

- **Sign in as test creator** replaces Apple and Google in an emulator build: the Auth emulator
  accepts a test account, and real sign-in needs the real config.
- **Simulate arrive** on the walk screen (debug builds only) stands you at the stop.
- **A simulated walk**, for pocket mode, walks the phone north at 5 m/s:

  ```bash
  xcrun simctl location booted start --speed=5 55.67985,12.59060 55.68615,12.59060
  ```

  Send QuizWalk to the background and watch Metro's `[pocket]` lines; the arrival notification
  appears as a banner.

- **After restarting the emulators**, the simulator still holds the old anonymous user, and joining
  says "You're offline". Reset its keychain, then open the app again:

  ```bash
  xcrun simctl keychain booted reset
  ```

- **The Android emulator** reaches the Mac's emulators after `adb reverse tcp:9099 tcp:9099`, and
  the same for `8080` and `5001`; then `QUALK_EMULATORS=1 npx expo run:android`.
- **A physical phone** can use Firestore and Auth on the Mac's emulators with
  `EXPO_PUBLIC_EMULATOR_HOST=<Mac's IP>`, but not the functions: React Native Firebase sends auth
  tokens to callables only on a loopback host. Test functions on a simulator, or against the live
  project.

## Running on phones

The app talks to the live project `qualk-a173e` when both Firebase config files are in `app/`:
`app/GoogleService-Info.plist` and `app/google-services.json`. They hold no secrets and are
committed.

### Builds

EAS builds the app (`app/eas.json`):

| Profile       | For                                                 | Install                                            |
| ------------- | --------------------------------------------------- | -------------------------------------------------- |
| `development` | Working with the Mac's dev server (fast changes)    | iPhone: registered devices only. Android: APK link |
| `preview`     | Testers: standalone, no dev server, App Check debug | iPhone: registered devices only. Android: APK link |
| `production`  | The stores: App Store build and Android App Bundle  | TestFlight and Google Play                         |

```bash
cd app && npx eas-cli@latest build --profile preview --platform all
```

A first build takes 30–45 minutes; later ones reuse the cache. There are no over-the-air updates, so
testers get a change by installing a new build.

**Adding a tester's iPhone** to `development` and `preview` builds needs its UDID in the ad hoc
provisioning profile: run `npx eas-cli@latest device:create`, send them the link, then build again.

**Installing an Android APK** (from a `development` or `preview` build):

1. Open the build link from EAS on the Android phone, or scan the QR code on the build page.
2. Tap **Download**, then open the `.apk` from the notification.
3. Android asks to allow installs from this source (Chrome or Files): tap **Settings**, switch on
   **Allow from this source**, go back, and tap **Install**.
4. Open QuizWalk. Allow location **While using the app**, and keep **Precise** on.

### Reaching the dev server from a phone

On the same Wi-Fi, the `http://<mac-lan-ip>:8081` that Metro prints works on both phones:

```bash
npm start -w @qualk/app
```

Away from the Wi-Fi (a field test on mobile data), use Tailscale. iOS refuses
`http://100.x.y.z:8081`: App Transport Security exempts private ranges but not the CGNAT range
Tailscale uses. Serve Metro under the tailnet's HTTPS name instead, which has a real certificate:

```bash
tailscale serve --bg --https 8081 http://127.0.0.1:8081
```

Both phones then use `https://<machine>.<tailnet>.ts.net:8081`. It has to be port 8081: the dev
client replaces any other port with Metro's default. Turn it off again with:

```bash
tailscale serve --https=8081 off
```

### Join links

`https://qualk.dk/play?code=…` opens the app on Android builds whose signing key is in
`hosting/.well-known/assetlinks.json`, and on iOS builds with the associated domain. On a phone
without the app, the page (`hosting/play.html`) shows the code to type in.

## Setting up a Firebase project

These steps connect a project to the app. They are done for `qualk-a173e`; a fork or a second
project repeats them.

1. **Register the apps.** `sh scripts/firebase-apps.sh` registers `com.lmunck.Qualk` (iOS) and
   `com.lmunck.qualk` (Android) and writes both config files into `app/`. If Firebase answers
   "Requested entity already exists", an app with that ID was removed less than 30 days ago: restore
   it under **Project settings → Your apps → Removed apps**, then run the script again.
2. **Android signing fingerprints.** Google sign-in on Android needs the signing key's SHA-1 on the
   Firebase Android app; without it, sign-in fails with "developer error". Copy the SHA-1 from
   [expo.dev](https://expo.dev) → the project → **Credentials** → **Android** → the keystore, then
   run `SHA1=AA:BB:… sh scripts/firebase-apps.sh`, which adds it and downloads a
   `google-services.json` with the sign-in client. Copies installed from Google Play are signed by
   Play's key, so its SHA-1 goes on as well (Play Console → **Test and release → App integrity → App
   signing**). `keytool -printcert -jarfile` can't read an EAS APK, which has no v1 signature: take
   fingerprints from the Play Console or `npx eas-cli@latest credentials`.
3. **Google Maps key for Android.** The iPhone uses Apple Maps and needs nothing. In the
   [Google Cloud console](https://console.cloud.google.com/), enable **Maps SDK for Android**, then
   create an API key restricted to **Android apps** (package `com.lmunck.qualk` with the SHA-1s from
   step 2) and to **Maps SDK for Android**. Store it in EAS so builds get it:

   ```bash
   cd app && npx eas-cli@latest env:create --name GOOGLE_MAPS_ANDROID_API_KEY --value <key> --environment development --environment preview --environment production --visibility sensitive
   ```

   Without the key, Android maps show a placeholder and everything else works.

4. **Sign-in providers.** Turn on Anonymous, Apple, Google and Email/Password under **Authentication
   → Sign-in method**. Email is for store review accounts; the app doesn't offer sign-up with it.
5. **Deploy** rules, indexes and functions ([`operations.md`](operations.md)). The first functions
   deploy enables a few Google Cloud APIs and takes 5–10 minutes. On a project's first deploy the
   Firestore-triggered functions can fail with "Permission denied while using the Eventarc Service
   Agent"; permissions take a few minutes to spread, and deploying again fixes it.
6. **Push credentials.** iPhone pushes use the APNs key EAS made with the first interactive iOS
   build. Android pushes need an FCM V1 key in Expo: Firebase console → **Project settings → Service
   accounts → Generate new private key**, then on expo.dev → **Credentials → Android → FCM V1
   service account key → Add** and upload the file. The file is a secret: keep it out of the repo.
   No new build is needed.
7. **App Check debug tokens** for `development` and `preview` builds: Firebase console → **App
   Check** → each app → **Manage debug tokens** → add a UUID. Put the same UUID in `app/.env.local`
   as `EXPO_PUBLIC_APP_CHECK_DEBUG_TOKEN=<uuid>`, and in EAS for `preview` builds. Store builds use
   App Attest and Play Integrity. Whether App Check is enforced is in
   [`operations.md`](operations.md).

The first iOS build with Sign in with Apple and push needs an Apple ID at the keyboard: run
`cd app && npx eas-cli@latest build --profile preview --platform ios` in a terminal and answer
**Yes** to logging in. EAS turns on the capabilities for the bundle ID and makes a new provisioning
profile. Capabilities come from `app/app.config.ts`, so turning one on by hand in the Developer
Portal doesn't hold: the next build syncs it back.

## Testing with people

Hand over a code, say nothing else, and watch. Note every hesitation.

**Players** (two phones, one walk):

1. Join with the code, and once by tapping the link.
2. Pick team or solo, name the team, allow location.
3. Wait in the lobby until the walk opens; tap **Start walk**.
4. Walk to each stop. When the question opens, gather round, tap **Show question**, answer. With
   notifications allowed, put the phone in a pocket between stops: it buzzes at the stop, and the
   notification opens the question. Try **Directions** once.
5. At one stop, open **Can't reach it** and try **I'm here** or **Skip**.
6. Put one phone in airplane mode for a stop, answer, and switch back. The score should catch up.
7. Force-quit the app mid-walk, reopen it and continue from Home.
8. Finish, look at the standings, wait for the final results, and share the result card.

**Creator:**

1. Generate a walk with **Generate for me**, and build one by hand with 3–5 stops: long-press the
   map, search for a place, or **Add stop here**.
2. Check the questions; swap one; try **Preview**; publish; share the invite.
3. Open the walk, watch the live monitor, end the walk, read the results and share them.

**Write down:** stops that unlocked early, late or never (and the GPS accuracy the walk screen
showed), how far from the stop a pocketed phone buzzed, anything that read wrongly, battery use over
the walk, and anything the tester asked about.

## Platform differences

- **Pocket mode** needs notifications allowed. Without them the screen stays on and the walk screen
  says "Keep QuizWalk open". On Android it runs as a foreground service with a notification of its
  own (`architecture.md`, Pocket mode).
- **Sharing an invite** on Android sends the message and link without the picture, because Android's
  share sheet takes text or a file, not both; the picture is **Share as a picture** on the Share
  screen. iOS sends all three together.
- **Stop names** on Android come from street names and Wikipedia; the iPhone also has Apple Maps'
  landmarks ([`generation.md`](generation.md), Naming stops).
