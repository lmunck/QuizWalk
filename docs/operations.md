# Operations

Running the live service on the Firebase project `qualk-a173e` (europe-west1). Commands run from the
repo root on a machine signed in with `npx firebase login`, as an owner of the project. Setting up a
project from scratch is in [`development.md`](development.md).

## Deploying

```bash
npx firebase deploy --only firestore:rules,firestore:indexes,functions --project qualk-a173e
```

```bash
npx firebase deploy --only hosting --project qualk-a173e
```

The functions build with esbuild (`npm run build -w functions`, run by the deploy), which bundles
`shared/` in. A cleanup policy on Artifact Registry deletes old function images. CI checks every
pull request; deploying is by hand, after merging.

**What is deployed:**

| Kind      | Functions                                                                                                                                                                    |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Callables | `publishWalk`, `openWalk`, `deleteWalk`, `duplicateWalk`, `deleteMyData`, `deleteAccount`, `routeForView`, `reroute`, `generateWalk`, `swapQuestion`                         |
| Triggers  | `onStopWritten`, `onAnswerCreated`, `onTeamUpdated`, `onStopUpdated`, `onWalkStatusChanged`, `onAlertCreated`, `onQuestionReported`, `topUpQuestions`, `writePlaceQuestions` |
| Scheduled | `hourly` (ends walks past their end time), `daily` at 04:00 Copenhagen time (retention)                                                                                      |

What each does is in [`spec.md`](spec.md) §8.

## Configuration and secrets

- **`functions/.env`** holds the parameters that aren't secret, committed: `ENFORCE_APP_CHECK`, the
  Gemini writer and checker models (`GEMINI_WRITER_MODEL`, `GEMINI_CHECKER_MODEL`; both need prices
  in `functions/src/llm/pricing.ts`), and the Overpass servers (`OVERPASS_URLS`).
- **Secret Manager** holds `ORS_API_KEY` (OpenRouteService) and `GEMINI_API_KEY`. Set one with
  `npx firebase functions:secrets:set <NAME> --project qualk-a173e` and deploy the functions again.
- **EAS** holds `GOOGLE_MAPS_ANDROID_API_KEY` for the builds, and the signing credentials.

## App Check

The app sends App Check tokens with every Firestore request and callable: App Attest on iPhone, Play
Integrity on Android, and the debug provider in `development` and `preview` builds. Enforcement is
**off**: `ENFORCE_APP_CHECK=false` for the callables, and Firestore is in monitor mode. Enforcement
switches on per Firebase service for every app in the project at once.

To turn it on:

1. **Play Integrity.** Play Console → the app → **Test and release → App integrity → Play Integrity
   API → Link a Cloud project** → `qualk-a173e`. Then Firebase console → **App Check → Apps** → the
   Android app → **Play Integrity**: the SHA-256 fingerprints are the ones already on the Firebase
   Android app.
2. **App Attest.** Check that **App Check → Apps** shows the iOS app registered with App Attest.
3. **Builds without the debug provider.** `production` builds leave `EXPO_PUBLIC_APP_CHECK_PROVIDER`
   unset; testers need those (TestFlight, Play testing tracks).
4. **Callables first.** Set `ENFORCE_APP_CHECK=true` in `functions/.env` and deploy the functions.
   Check that publishing, opening and generating a walk still work on both platforms.
5. **Watch Firestore for about a week.** **App Check → APIs → Cloud Firestore** shows verified and
   unverified requests. Wait until nearly all requests from current builds are verified.
6. **Enforce** on the same page. It takes up to 15 minutes; **Unenforce** undoes it.
7. **Tidy the debug tokens.** Delete every token that was in a build given to testers (it can be
   read out of the build), and keep only those for your own simulator or emulator.

## The question bank

`questionBank` is filled ahead of time ([`generation.md`](generation.md), The question bank). Every
script works against the emulator unless `--project` is given.

| Task                                       | Command                                                                             |
| ------------------------------------------ | ----------------------------------------------------------------------------------- |
| Load or update the seed files              | `npx tsx scripts/import-question-bank.ts --project qualk-a173e` (`--dry-run` first) |
| Write more with Gemini, within a spend cap | `npx tsx scripts/fill-bank.ts --project qualk-a173e --cap 10` (`--dry-run` first)   |
| Counts and spend                           | `npx tsx scripts/review-bank.ts stats --project qualk-a173e`                        |
| A sample to read                           | `npx tsx scripts/review-bank.ts sample --project qualk-a173e --per 6`               |
| Questions with reports or bad stats        | `npx tsx scripts/review-bank.ts flagged --project qualk-a173e`                      |
| Find questions by pattern                  | `npx tsx scripts/review-bank.ts search "<regex>" --project qualk-a173e`             |
| Hide, or bring back, a whole batch         | `review-bank.ts flag-batch <batch>` / `unflag-batch <batch>`                        |

Each script's header lists its options. The seed files are checked with
`node content/question-bank/check.mjs`
([`content/question-bank/README.md`](../content/question-bank/README.md)). Top-ups and place
questions run by themselves and stay within their daily caps.

## Reports and moderation

_Report question_ writes one `questionReports` document per person and question, and
`onQuestionReported` acts on bank questions at once ([`generation.md`](generation.md), Reports and
blocking). Reports on questions creators wrote wait for review.

**An email for every report.** Every report is logged as "Report on a bank question" or "Report on a
creator-written question". The Cloud Monitoring alert policy "QuizWalk question report" watches for
them with this log query and emails `privacy@qualk.dk`, at most once every 5 minutes:

```text
jsonPayload.message=~"^Report on a (creator-written|bank) question"
```

**See the open reports:**

```bash
npx tsx scripts/review-bank.ts list-reports --project qualk-a173e
```

Add `--all` for closed ones too. Reports are grouped by question, with each reason's count; a
creator-written question shows its walk, creator and stop. Reporters are never shown.

**Act on them:**

| What                            | Command or place                                                                                                                                                     |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A bank question is fine, or bad | `review-bank.ts keep <id>`, or `review-bank.ts block <id> --note "why"`. Both close its reports                                                                      |
| A creator's question is fine    | `review-bank.ts close-reports stop:<walkId>/<stopId> --note "why"`                                                                                                   |
| Remove a walk                   | `review-bank.ts remove-walk <walkId>`: the walk with its stops, teams, answers, positions, alerts, join code and generation job, also while open. Closes its reports |
| Stop a creator signing in       | Firebase console → **Authentication** → the user (the owner id `list-reports` prints) → **Disable account**. Their walks stay until removed                          |

Closing a report sets `reviewedAt` and `reviewNote` on it. The report itself goes when the reporter
deletes their data or account.

## Personal data and retention

- **`daily`** deletes every walk's teams, answers, positions and alerts 30 days after it ends,
  releases its join code, trims players' `playing` lists and sets `participantDataDeletedAt`. It is
  idempotent: a run that stops part-way is finished by the next.
- **`deleteMyData`** and **`deleteAccount`** run from Settings in the app; what each removes is in
  [`spec.md`](spec.md) §13 and [`architecture.md`](architecture.md), Deleting data.
- **Sign in with Apple** tokens are revoked on account deletion when Firebase's Apple provider has
  its OAuth code flow configuration (Services ID, team ID, key ID and private key) filled in.
  Without it, deletion still works and the failed revoke is logged.
- The privacy policy is `hosting/privacy.html` (<https://qualk.dk/privacy>), with `privacy@qualk.dk`
  as the contact.

## Costs and limits

- A Google Cloud **budget alert** is set at $10 a month. Running costs are in [`spec.md`](spec.md)
  §15.
- **OpenRouteService**'s free plan allows 2,000 routes a day. Each Refresh is one or two.
- **Gemini** spend is recorded in `bankMeta/spend` by source (`fill`, `topUp`, `place`);
  `review-bank.ts stats` shows it.
- **Per-creator rate limits** on the callables are in `RATE_LIMITS` (`shared/src/callables.ts`).
