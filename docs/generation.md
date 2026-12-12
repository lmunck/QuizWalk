# Generated walks and the question bank

How _Generate for me_ makes a walk, and where its questions come from. The screens and the rules are
in [`spec.md`](spec.md) §3 (C2–C5, P4) and §8; this document is the how and the why.

![Zoom and turn the map, tap Refresh: the view becomes four points, OpenRouteService routes a walking loop through them, stops are spaced evenly along it and named, and each gets a question from the bank](images/generation.svg)

## Overview

Generation starts from the route, not from places.

- **The route** is geometry plus OpenRouteService (ORS), with no language model. It comes from what
  the creator sees on the map.
- **Most questions** come from a bank built ahead of time and shared by every walk. A trivia
  question doesn't depend on where its stop is, so it works as well in a forest or a village as in a
  city centre.
- **Local questions** are about the place at a stop: built from its Wikidata facts at once, and
  written from its Wikipedia article in the background for the next walk.

So the route and the quiz don't depend on each other. A creator can get a new route without losing
the trivia questions, and can swap a question without changing the route. Generating a walk takes a
few seconds and never waits for a language model, and nobody can run up a token bill by calling
`generateWalk` in a loop.

## The map screen

C2's _Generate for me_ (`app/src/app/generate.tsx`) is a map above a sheet.

- **Zooming sets the size of the walk and rotating the map sets its direction.** The route goes "up"
  the screen from the start.
- **The Start pin is fixed at the bottom centre** of the usable map, and the map moves under it,
  like _Move pin_'s crosshair. The map opens with about 2.4 km from top to bottom and the creator's
  location under the Start pin (Nyhavn, Copenhagen, when the location is unknown). _New route_ fits
  the walk's existing route instead.
- **There is no distance limit.** A 40 km walk is the creator's choice.
- **Tilt is off**: a tilted map shows more ground at the top than at the bottom, which would distort
  the shape.
- **Search, My location and a compass button** sit beside the map. Search and My location move the
  map so the place sits under the Start pin, keeping the zoom and turn; the compass button turns the
  map back to north-up. Zooming and turning are by pinch and twist.
- **The sheet** holds _Questions in_, Auto or categories (one row that scrolls sideways; _Auto_ is
  exclusive), difficulty, the number of questions (4–12) and the actions **Refresh** and **Next**.
  Its handle hides the options, leaving the summary, Refresh and Next, so a small screen sees more
  map; the usable area grows with it, and the place under the Start pin stays put.
- **The number of questions follows the view's length**, about one per 350 m, until the creator
  changes it. Zooming changes the stepper (what the next Refresh will use), while a drawn route
  keeps the count it was made for. Changing the stepper after a Refresh spaces the stops again along
  the same loop, exactly as `generateWalk` spaces them, so no new Refresh is needed; if the loop is
  too short for the new count, Next is disabled.
- **As C2 opens, it wakes the servers**: `routeForView` and `generateWalk` with `{ warmUp: true }`
  answer `{ warm: true }` at once, before the sign-in check and the rate limit, so the first Refresh
  and Next don't wait 2–3 s for a function to start.
- **The map credit** "© OpenStreetMap contributors · openrouteservice" sits under the top bar, where
  it doesn't cover the Start pin.

## How Refresh makes a route

1. **Four points.** The phone takes the usable map area (the screen less the status bar, the top row
   and the sheet) and shrinks it by 18% (`VIEW_SHRINK`). The four points are the midpoints of its
   edges: the start at the bottom, one at each side and one at the top. On a phone that gives a
   diamond taller than it is wide, which fills the view. react-native-maps' `coordinateForPoint`
   turns screen points into coordinates and takes care of rotation on Apple and Google maps alike
   (`viewScreenPoints` in `shared/src/route.ts`).
2. **Route.** `routeForView` sends the four points to ORS `foot-walking` as one loop: start → side →
   top → other side → start. ORS moves each point to the nearest walkable path. If a point is too
   far from any path (open water, a park with no paths), the function moves it towards the start and
   tries again.
3. **Fit.** Walking routes bulge outside the straight lines between points, which is why the area is
   shrunk first. If the route still leaves the view, the function shrinks the shape and routes once
   more before it answers.
4. **Stops** are spaced evenly along the routed line (`spaceStops`), so every stop can be reached on
   foot. Stop _i_ of N sits at length × _i_ / N, which puts the last stop back at the start: groups
   end where they met, and the walk's distance (spec §4) is the whole loop.
5. **A second Refresh on the same view** moves the three far points a little (`variant` counts up
   while the view and the count stay the same), so it gives a different route.

### When Refresh is disabled

Stops have to be far enough apart that their unlock circles (up to 60 m) don't overlap and GPS
jitter can't unlock the next stop early. The minimum is 150 m between stops (`MIN_STOP_SPACING_M`):

> loop length ≥ number of questions × 150 m

So 8 questions need 1.2 km and 12 need 1.8 km.

- **The phone checks before any network call.** Each time the map stops moving, `refreshCheck` works
  out the straight-line distance around the four points. A walking route between the same points is
  almost always longer, so below the minimum Refresh is disabled with "Zoom out, or choose fewer
  questions."
- **The server checks the real route.** Now and then two points land on the same path (both in a
  lake, moved to the same shore path), and the route comes back shorter than the estimate. Then the
  previous route stays and C2 says "Couldn't fit 8 stops here. Zoom out a little."

A Refresh costs one or two ORS calls and no tokens.

## Naming stops

_Next_ creates the draft walk with the last Refresh's route and calls `generateWalk`. Its first step
moves each stop to something worth naming: "Stop 3 · The fountain" rather than "Stop 3 ·
Vesterbrogade".

- **The phone does the lookups.** After each Refresh, C2 looks up `namingPoints(route, count)` (the
  start and the stops, as `spaceStops` places them): the street from the phone's geocoder
  (`expo-location`: Apple's on iPhone, Google's on Android), and on iPhone the landmarks within 100
  m from Apple Maps (`MKLocalPointsOfInterestRequest`, in `app/modules/qualk-places`). Lookups run
  one at a time, since Apple throttles bursts, and a new Refresh drops the old route's lookups that
  haven't started. They usually finish while the creator looks at the map; Next waits at most 4 s
  more (`app/src/location/nearby.ts`).
- **The server picks.** C3 sends the results as `nearby` (`PhoneNearby` in
  `shared/src/callables.ts`). The server scores Apple's categories on the same scale as
  OpenStreetMap tags (`functions/src/places/phone.ts`), drops shops and cafés, and adds Wikipedia's
  documented places (GeoSearch), waited for at most 5 s. A stop moves to a landmark within 50 m of
  the path and 80 m along it, sits on the path next to it, and stays 120 m from the next stop (two
  60 m unlock circles). Shops, offices, hotels and commercial galleries don't name stops. A stop
  with nothing nearby takes its street's name.
- **Android has no free landmark search.** Google's Places API needs a key, costs money past a
  monthly allowance, and its terms limit keeping place names beyond 30 days, while walks keep their
  stop names. So Android walks get street names from the phone and landmarks only where Wikipedia
  has an article.
- **Apple's categories are uneven.** Landmarks, castles and monuments are reliable, but Apple also
  files some small businesses as museums, theatres, libraries or universities. Those categories
  score below a Wikipedia article, so they name a stop only when nothing better is near.
- **Without `nearby`** (every lookup failed, or an older app build), the server asks OpenStreetMap's
  Overpass for each stop instead (one bounded query per stop, so a 40 km walk costs the same as a
  short one), waiting at most 8 s with Wikipedia asked at the same time.
- **Names come in the phone's language**, and a Danish walk names Wikipedia places by their Danish
  article title ("Rosenborg Slot").

## Choosing questions

The creator picks **Auto**, or one or more categories from a fixed list
(`shared/src/categories.ts`): History, Geography, Science, Nature & animals, Space, Sport, Music,
Film & TV, Food & drink, Art & books, Words & language, and _Local_.

- **Auto** mixes categories that suit the difficulty (it leaves Words & language out for Kids).
  Wherever a stop is next to a documented place, it may use a _Local_ question there, at up to half
  the stops, so a city-centre walk might get 3 local and 5 trivia questions and a forest walk all
  trivia. No walk fails because there aren't enough places.
- **_Local_ with other categories** gets its share of the stops; **_Local_ alone** gets every stop
  that has a place, and trivia from Auto's categories elsewhere.
- **There is no free-text topic.** A fixed list is what lets every request be answered from the
  bank.
- **Subcategories** the creator never sees spread a walk's questions, so History doesn't give eight
  questions about Vikings. A subcategory that doesn't suit a difficulty has no pool there (music
  theory, classic films and poetry for Kids; children's TV for Expert).

`generateWalk` then:

1. names the stops (above);
2. picks trivia from the bank (below);
3. for _Local_ stops, finds each stop's nearest Wikidata place and uses its stored questions,
   building fact questions for places no walk has used (Local questions);
4. titles the walk "{Category} walk from {start}", or "Quiz walk from {start}" for Auto or several
   categories ("History walk from Kongens Nytorv"); the creator can change it in C4;
5. writes the stops and the `generationJobs/{walkId}` progress, and queues the background writer for
   new places.

**Picking** (`functions/src/bank/store.ts`) leaves out every bank question in the creator's walks
(read from their stops' `bankQuestionId`), reads a window of up to 60 questions from a random point
in each pool (`rand` and a range query), keeps two questions on the same fact out of one walk, falls
back to other pools of the same categories and then Auto's, and shuffles the right answer in among
the wrong ones (stored apart, which also removes a model's habit of putting the right answer in the
same slot).

**Swap** (C5) and _**Suggest a question**_ take another question from the bank the same way, with no
model call. A _Local_ stop gets another question about its place while there are any; _Suggest a
question_ next to a documented place returns a _Local_ one and the place's name. Swap's _Local_
lookup asks Wikipedia only, not Overpass.

**New route** (C4) goes back to C2 on the walk's area and runs Next on the same walk: trivia and the
creator's own questions are kept in order, and _Local_ ones are picked again for the new places.

## Local questions

Place questions are stored per Wikidata place (`places/{placeKey}`, key `wikidata:Q123`, or
`wikidata:Q123:da` in Danish) and reused by every later walk that passes it.

- **From Wikidata's facts, at once** (`functions/src/places/facts.ts`). Built from patterns with no
  model writing or checking them: the year a place dates from (`P571`) or opened (`P1619`), who
  designed it (`P84`), its style (`P149`) and its height in metres (`P2048`). Two Wikidata calls
  cover every new place on the walk, waited for at most 4 s. Wrong answers come from the fact itself
  (years and heights in a row either side, the right one at a random place in the row), from eleven
  common styles, or from the other new places' architects; a question is left out when there aren't
  three fair ones. Years Wikidata marks approximate, gives only to the decade, or disagrees about
  are left out, and so is a year question about a place only a few years old. A walk has at most two
  questions built from the same kind of fact. They are stored like any place question, with `fact`
  set, `model: 'wikidata'` and the Wikidata page as `source`.
- **From Wikipedia, in the background.** A place with fewer than two fact questions (`FACTS_ENOUGH`)
  goes to the writer after the walk is written: `generateWalk` queues up to four in
  `placeWrites/{placeKey}`, and `writePlaceQuestions` writes about five from the article, leaving
  out repeats of the fact questions. A place needs at least 800 characters of article text. The
  queue document is the lock: one write per place at a time, a failed one retried after 15 minutes
  by a later walk, and at most 100 a day. So the first walk past a place gets its fact questions or
  trivia, and the next walk gets the writer's.
- **Answers are checked against the article** before the checker runs (`answerInArticle` in
  `functions/src/bank/write.ts`): a written question whose answer's numbers aren't in the article,
  or, in an English article, none of whose longer words are, is dropped unchecked. Then the checker
  model fact-checks the rest against the article.
- **Each place question has its own difficulty** (about 2 kids, 2 mixed, 1 expert), and picks prefer
  the walk's.
- **Every _Local_ question carries `unverified`**, so C4 shows "Check this answer" and C5 says which
  article it was written from, until the creator saves the stop.

`places/{placeKey}` records the place even when no good question came out, so it isn't tried on
every walk, with `facts` (how many of its questions are fact questions) and `writtenAt` (when the
writer ran).

## The question bank

`questionBank` holds every question, one document each, read and written by functions only. A
**pool** is one language, category, subcategory and difficulty; its key is `history.medieval.kids`
in English and `da.history.medieval.kids` in Danish (`poolKey`).

**Where the questions come from:**

- **The seed bank**, written by Claude Code sessions (a Sonnet writer and an independent Opus
  reviewer per subcategory) as JSON files in
  [`content/question-bank/`](../content/question-bank/README.md), English and Danish, and loaded
  with `scripts/import-question-bank.ts`. The import maps the files' ids onto the live categories,
  skips duplicates of bank questions, keeps the files' ids as document ids and never overwrites
  stats.
- **Gemini-written questions**, made by `scripts/fill-bank.ts`: a fast model writes 20–25 questions
  per call (`GEMINI_WRITER_MODEL`) and a different, stronger one checks them
  (`GEMINI_CHECKER_MODEL`), both set in `functions/.env`. A question that fails the check is
  dropped, not rewritten. The fill is breadth first (every pool gets a batch before any gets a
  second), resumable, and stops at its spending cap; ids are a hash of the pool and the text, so a
  repeated batch can't make duplicates. A bulk load carries a `seedBatch` tag, so
  `review-bank.ts flag-batch` can hide a whole batch in one step and `unflag-batch` bring it back.
- **Top-ups.** When a pick sees fewer than 24 unused questions in an English pool (twice a
  12-question walk), it queues a top-up: `bankTopUps/{poolKey}` is the lock, and `topUpQuestions`
  writes 20–25 more, with the pool's existing correct answers in the prompt so they don't repeat. A
  6-hour cooldown per pool and at most 20 a day, so a bug can't run up a bill. Danish pools are
  filled only from the seed files.

**Rules every question follows** (in the prompts, in `writtenQuestionProblem`, and in
`content/question-bank/check.mjs`): one right answer that can't be argued with and three plausible
wrong ones; at most 150 characters for the question and 40 per answer (the seed files also keep
explanations to 220, and the server refuses anything over 200, 80 and 300); only facts that stay
true (no "current" office holders, records or counts); no trick or "Which is NOT" questions; nothing
offensive, gory, sexual or divisive, and no alcohol at kids level; simple words and British
spelling, for players with English as a second language. Each question records the models that wrote
and checked it and when.

**All LLM spend** is recorded in `bankMeta/spend` by source (`fill`, `topUp`, `place`), priced from
`functions/src/llm/pricing.ts`.

## Reports and blocking

_Report question_ on P4's answer feedback covers Google Play's policy on AI-generated content and
Apple's guideline 1.2 on content creators write. The player picks a reason (wrong answer, offensive,
confusing); each person can report a question once, because the report's id is built from the
question and the uid. Two more signals need no extra UI:

- **A creator replacing, editing or deleting a bank question** in C4 or C5 counts against it.
  `onStopWritten` counts it from the trigger's auth context, so writes by functions don't count;
  editing counts because the app drops the stop's `bankQuestionId` in the same write.
- **The share of teams that answer correctly.** `onAnswerCreated` adds every answer to the bank
  question's counts. When only a few teams get a question right, the marked answer is usually wrong.
  The counts are totals with no personal data, so they stay after answers are deleted.

What happens next (`shared/src/bank.ts`, `onQuestionReported`):

- One _offensive_ report hides the question until it has been reviewed.
- 3 _wrong answer_ reports, 5 _confusing_ ones, under 10% correct once 10 teams have answered, or
  replacements in at least 5 walks and half the walks it was in, **flag** it. Flagged questions are
  hidden, not only listed, until reviewed: a question that is probably wrong shouldn't reach the
  next walk while it waits.
- A **blocked** question is never picked again, and top-ups refill its pool.
- Only a team of the walk can report, and a bank question only as it is on that stop; otherwise
  anyone could hide any question with a fresh anonymous account.
- Reports about questions creators wrote change nothing by themselves and wait for review.
- Stops copy the question text, so blocking never changes a walk a team is halfway through.

Every report is logged ("Report on a … question") for an email alert. Reviewing them is
`scripts/review-bank.ts` ([`operations.md`](operations.md)).

## Quiz languages

A walk's questions, answers and explanations are in its **quiz language**; the screens, the store
listings and everything else stay English.

- **A walk has `lang: 'en' | 'da'`**; missing means English, and the rules allow only those two.
  C2's **Questions in** starts in the phone's language when there are questions in it
  (`expo-localization`, `app/src/lib/quizLang.ts`), else English; _New route_ keeps the walk's;
  _Build it myself_ takes the phone's language too, for _Swap_ and _Suggest a question_. C4's
  summary line ends "· Danish questions" on a Danish walk.
- **Bank questions carry `lang`**, and every pool query asks for one, so each language's pools are
  separate with no other change to picking, Swap, reports or the correct-rate checks. The bank's
  pick index starts with `lang`.
- **Categories per language** (`LANG_CATEGORIES`): English has them all; Danish has History,
  Geography, Nature and Words & language. C2 offers only those (plus _Local_), Auto mixes only
  those, and a Danish walk never falls back to English trivia. Four Danish subcategories have no
  questions yet (History's everyday life, Geography's rivers, lakes and seas, Nature's how animals
  live, Words' word meanings); a walk that draws one fills it from the category's other Danish
  pools.
- **Local questions per language.** A place has its own key, record, questions and background write
  per language. Danish fact questions use Danish patterns ("Hvilket år er Rundetårn fra?") and fixed
  Danish names for the styles. The writer writes Danish from the Danish article where there is one,
  and the checker also fails unclear Danish.
- **The Danish bank is written fresh in Danish, not translated**, so it suits Danish players (more
  Danish history, places and language). Its format and rules are in
  [`content/question-bank/da/README.md`](../content/question-bank/da/README.md).
- **Changing language on _New route_** drops the walk's kept bank questions; the creator's own
  questions stay. _Swap_ proposes only questions in the walk's language.

**Adding a language:** an entry in `QUIZ_LANGS` and `QUIZ_LANG_LABELS` (`shared/src/langs.ts`), its
categories in `LANG_CATEGORIES`, its fact-question patterns in `functions/src/places/facts.ts`, its
words in the checker prompt and in `check.mjs`, a rule in `firestore.rules`, and its bank in
`content/question-bank/<lang>/`.

## Callable contracts

The types are in `shared/`: callables in `callables.ts`, the phone-side route helpers in `route.ts`,
categories in `categories.ts`, and the bank and report types in `bank.ts`. Every callable needs a
signed-in creator (Apple, Google or email) and App Check, and its errors are `HttpsError`s whose
`details` is a `CallableErrorDetails` (`reason`, `retryAfterS`, `minLengthM`, `distanceM`,
`problems`). The `message` can always be shown as it is.

**C2: the map screen**

- `viewScreenPoints(frame)` takes the map's size and its covered edges and returns the screen points
  of the shrunk diamond (`start`, `left`, `top`, `right`) and the usable area's four `corners`. Each
  goes through `coordinateForPoint`. The Start pin is drawn at `start`.
- Each time the map stops moving, `refreshCheck(view, questionCount)` says whether Refresh is
  enabled, with a `message` when it isn't. The stepper's default is
  `defaultQuestionCount(straightLineLoopM(view))` until the creator changes it, within 4–12
  (`QUESTION_COUNT_MIN`, `QUESTION_COUNT_MAX`).
- **Refresh**: `routeForView({ view, corners, questionCount, variant })`. `variant` is 0 for the
  first Refresh on a view and counts up while the view and the count stay the same. The response has
  `route` (`polyline`, `distanceM`, `durationS`), `start` (the Start pin moved onto a path), `stops`
  (`location`, `alongM`; the last is back at the start) and `fitsView`. The app draws
  `decodePolyline(route.polyline)` and the stops, and the summary
  `walkSummaryLine(questionCount, route.distanceM)`. Errors: `tooShort` keeps the previous route
  with its message; `unroutable`, `tooBig` and `unavailable` say what to do; `rateLimited` comes
  with `retryAfterS`.
- **Next** creates the draft, or updates it for _New route_, with `route` and `start` from the last
  Refresh, `categories` (empty for Auto), `difficulty`, `lang`, `shape: 'loop'` and a placeholder
  title that `generateWalk` replaces. It waits for that write (the function reads the walk on the
  server), subscribes to `generationJobs/{walkId}` and calls
  `generateWalk({ walkId, questionCount, nearby })` with the count the drawn stops have.

**C3: generating**

- `generationJobs/{walkId}` (`GenerationJobDoc`): `status` (`running`, `done`, `failed`), `steps`
  (`naming`, `picking`), `step` (1-based, the step running now; equal to `steps.length` when done),
  `stepDetail` (one line per finished step) and `error`. The labels are `GENERATION_STEP_LABELS`. No
  question text is written, so _Play it myself_ has no spoilers.
- The job id is the walk id, so C3 and Home find it without being told, and it can be read before it
  exists, so C3 subscribes first. The call returns `{ jobId, title, stopCount, localCount }` once
  the walk is written; if the app leaves C3, the function keeps running (timeout 5 minutes) and the
  job records the outcome. A job still `running` more than `GENERATION_STALE_MS` (6 minutes) after
  `updatedAt` has failed. One call per walk per phone: a small registry outside the screen keeps it,
  so leaving C3 and coming back never calls twice.
- _Try again_ calls `generateWalk` again. Home finds walks being generated with `generationJobs`
  where `ownerUid == uid` and `status == 'running'`. `noQuestions` means the bank has nothing for
  the choice; C3 offers _Add stops manually_.

**C4, C5**

- **Reroute**: `reroute({ walkId })` after the pins settle. It writes `route` (with `key`),
  `distanceM` and each stop's `offPath` / `onWater` warnings, and returns them (`RerouteResponse`).
  Pins are not moved: the creator put them there. A pin is _Off path_ when the nearest walkable path
  is further than its radius less 10 m; _on water_ when an Overpass `is_in` query (waited for at
  most 6 s) finds it inside water. Open sea outside the coastline isn't a polygon in OpenStreetMap,
  so a pin far out at sea is only _Off path_. While `route.key` equals `routeKey(start, stops)`, the
  walk's distance is the routed one; after an edit it is straight lines until reroute runs. The app
  waits for its queued writes before calling, tries each set of pins once per visit, and moving a
  pin drops its old warnings in the same write (`app/src/features/useReroute.ts`).
- **Swap**: `swapQuestion({ walkId, stopId, exclude })` returns a `proposal` (`ProposedQuestion`) or
  `null`, and writes nothing. `exclude` holds the ids already offered. Accepting fills the editor;
  saving writes `question`, `options`, `correctIndex`, `explanation`, `source`, `bankQuestionId`,
  `origin` and the proposal's `warnings`.
- **Suggest a question**: `swapQuestion({ walkId, location, exclude })` for a stop with no question
  yet, with `placeName` for the stop's name when it is a _Local_ question.
- **Editing a bank question** (its text or answers) deletes the stop's `bankQuestionId` in the same
  write: the question is no longer the bank's, and the change counts against it.

**P4: Report question**

- The app creates `questionReports/{questionReportId(target, uid)}` with
  `{ uid, reason, createdAt: serverTimestamp(), walkId, stopId }`, plus `questionId` when the stop
  has a `bankQuestionId`. The choices are `REPORT_REASON_LABELS` and the thanks `REPORT_THANKS`. It
  is not awaited, like every player write. A second report from the same person is refused by the
  rules (`permission-denied`), which the app treats as already reported.

## Limits and cost

`RATE_LIMITS` in `shared/src/callables.ts`, per creator: 30 Refreshes an hour, 20 generated walks a
day, 120 swaps an hour and 60 reroutes an hour, kept in `rateLimits/{uid}`.

| What                          | Cost                                                                     |
| ----------------------------- | ------------------------------------------------------------------------ |
| Refresh                       | One or two ORS routes; ORS's free plan allows 2,000 a day                |
| Generate (naming and picking) | Wikipedia and Wikidata calls; no tokens                                  |
| A new place's writer          | About a cent of Gemini; never for places with two or more fact questions |
| A top-up                      | A few cents of Gemini; at most 20 a day                                  |
| Swap, Suggest a question      | Firestore reads only                                                     |
