# CLAUDE.md

Orientation for AI agents (and humans) working on QuizWalk. Read `README.md` for
what the app is, `docs/spec.md` for what it does, `docs/README.md` for the rest of
the docs, and `docs/store/checklist.md` for where the release stands.

## What it is

QuizWalk (code name and IDs: **qualk**) turns any walk into a quiz. A creator
generates a walk from the map, or builds one stop by stop; teams walk to each
stop, answer its question, and compete on a live leaderboard.

- **App:** Expo (React Native + TypeScript), one codebase for iOS and Android.
  Bundle/package `com.lmunck.qualk`, Expo owner `lmunck`, scheme `qualk`.
- **Backend:** Firebase project `qualk-a173e` (Firestore, Auth, Cloud Functions,
  Hosting, App Check).
- **Services:** OpenRouteService (routing), OpenStreetMap and Wikipedia
  (places and facts), Gemini API (question generation), Google Maps (Android maps).
- **Question bank:** about 10.5k English and 2.8k Danish questions in Firestore,
  filled and reviewed by `scripts/fill-bank.ts` and `scripts/review-bank.ts`.

## Status

The app is built and the backend is live on `qualk-a173e`. The store release is
under way: `docs/store/checklist.md` is the one place that says where it stands on
both stores. Update it, not this file, when a release step moves.

## Layout

| Folder                   | What                                                                                                                                                |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/`                   | The Expo app. Routes in `app/src/app/` (Expo Router); features, location, auth and theme beside it. Read `app/AGENTS.md` before touching Expo APIs. |
| `shared/`                | Pure TypeScript used by app and functions: rules, scoring, geo, compass, pocket mode, join codes, types. Unit-tested.                               |
| `functions/`             | Cloud Functions: walk generation, routing, places, LLM, bank, privacy, push, reports, rate limits.                                                  |
| `rules-tests/`           | `firestore.rules` tests against the emulator.                                                                                                       |
| `hosting/`               | The public site: landing, play link, privacy, `.well-known` link files.                                                                             |
| `content/question-bank/` | Seed questions.                                                                                                                                     |
| `design/`                | The design reference (`*.dc.html` screens, `canvas.json`).                                                                                          |
| `scripts/`               | Bank fill/review/import, screenshot framing, store graphics, seeding.                                                                               |
| `docs/`                  | Spec, architecture, generation, development and operations; `docs/store/` for release.                                                              |

## Commands

Node 22 (`.nvmrc`), npm workspaces.

```bash
npm install
npm run format:check && npm run typecheck && npm run lint && npm test
npm run test:rules && npm run test:functions   # Firestore emulator, needs Java 21+
npm run validate:hosting
```

Running the app against the emulators and on phones: `docs/development.md`.
Deploying and running the live service: `docs/operations.md`.

## Rules

- **Docs describe what is.** Present tense, no dates, milestones or "was/now"
  history: that lives in git. Code comments cite docs by section
  (`docs/spec.md §8`, `docs/architecture.md, Pocket mode`); keep those headings
  stable or update the comments with them.

- **CI is the gate.** `.github/workflows/ci.yml` runs format, typecheck, lint,
  tests, emulator tests and both app bundles on every PR. Work on a branch,
  open a PR, merge when green.
- **Expo changes every SDK.** The app is on Expo SDK 58. Check the versioned
  Expo docs before writing Expo/EAS code (`app/AGENTS.md`).
- **`ios/` and `android/` are generated.** Native behaviour goes in
  `app/app.config.ts` and config plugins, never in hand-edited native folders.
- **Location is "When In Use" only.** The store texts and Play declarations
  promise it. A change that needs background location changes the store
  submissions too (`docs/store/google-play.md` §5).
- **Store texts are pasted whole.** A change to anything a store text describes
  means updating `docs/store/app-store.md` / `google-play.md` in the same PR.
- **Never commit secrets or reviewer credentials.** Release builds in
  `docs/store/play/` are git-ignored.
- **Store submission and console changes are the owner's.** Prepare, then say
  what to click.
- Code and IDs say `qualk`; the store name is "QuizWalk". Light mode only.
