# Seed question bank

Multiple-choice trivia for the shared question bank ([`docs/generation.md`](../../docs/generation.md),
The question bank). `scripts/import-question-bank.ts` loads these files into `questionBank`;
the app never reads them directly.

**What is here:** 2,259 English questions in four of the eleven trivia categories: History,
Geography, Science, and Nature (mammals). The live bank's other English questions are written by
Gemini with `scripts/fill-bank.ts`. _Local_ has no seed questions: they are written per place.

**Danish** questions are in [`da/`](da/README.md), with the same format plus `"lang": "da"`.

## Files

One file per subcategory, at `<category>/<subcategory>.json`:

```json
{
  "category": "history",
  "subcategory": "middle-ages",
  "questions": [
    {
      "id": "history.middle-ages.kids.01",
      "difficulty": "kids",
      "question": "What did Vikings use to cross the sea?",
      "correct": "Longships",
      "wrong": ["Hot-air balloons", "Steamships", "Submarines"],
      "explanation": "Viking longships were long, narrow and light…",
      "writtenBy": "claude-sonnet-5-5",
      "checkedBy": "claude-opus-5-5"
    }
  ]
}
```

- `id` is `<category>.<subcategory>.<difficulty>.<NN>`, numbered from 01 within each difficulty.
- `difficulty` is `kids`, `mixed` or `expert`. A pool is one subcategory at one difficulty.
- `correct` and `wrong` are stored apart; the app shuffles them when a question is picked.
- `writtenBy` and `checkedBy` are the model ids. They map to `model` and `checkModel` in
  `BankQuestionDoc`.

## Categories and subcategories

| Category  | Subcategories                                                                                                                                                                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| history   | ancient-world (The ancient world), middle-ages (Vikings and the Middle Ages), explorers-empires (Explorers and empires), industrial-age (Inventions and the industrial age), twentieth-century (The 20th century), nordic-history (Danish and Nordic history) |
| geography | countries-capitals (Countries and capitals), mountains-rivers (Mountains, rivers and lakes), oceans-islands (Oceans, seas and islands), world-landmarks (World landmarks), europe (Europe), flags-symbols (Flags and symbols)                                 |
| science   | human-body (The human body), chemistry (Chemistry and the elements), physics (Physics and forces), earth-weather (Earth and weather), maths (Maths and numbers), technology (Technology and computers)                                                        |
| nature    | mammals, birds, sea-life, insects (Insects and small creatures), plants (Plants and trees), dinosaurs (Dinosaurs and prehistoric life)                                                                                                                        |
| space     | planets, sun-moon, stars-galaxies, space-missions, astronauts, space-science (How space works)                                                                                                                                                                |
| sport     | football, olympics, racket-sports (Tennis and racket sports), cycling-running, winter-sports, rules-equipment                                                                                                                                                 |
| music     | classical, pop-rock, instruments, film-stage (Film and stage music), music-theory (Notes, terms and theory), world-music (Music around the world)                                                                                                             |
| film-tv   | animation (Animated films), classic-films, childrens-tv, film-making (How films are made), characters (Famous characters), fantasy-scifi (Fantasy and science fiction)                                                                                        |
| food      | fruit-veg, world-dishes, baking-sweets, food-science, food-origins (Where food comes from), drinks                                                                                                                                                            |
| art-books | painting (Painters and paintings), architecture (Sculpture and architecture), childrens-books, classic-novels, myths (Myths and legends), fairy-tales                                                                                                         |
| words     | word-origins, languages (Languages of the world), idioms (Idioms and sayings), writing-systems (Alphabets and writing), place-names (Names of places), synonyms (Opposites and synonyms)                                                                      |

These are the ids the files use. The import maps them onto the app's categories in
`shared/src/categories.ts` (`functions/src/bank/importBank.ts`), so `middle-ages` becomes
`medieval`, for example.

## Rules for every question

- One correct answer that can't be argued with, and three plausible answers that are clearly
  wrong. All four are different.
- The question is at most 150 characters and ends with "?". Each answer is at most 40. The
  explanation is at most 220: one or two sentences that teach something more.
- Only facts that stay true. No "current", "latest", "today" or "so far", no office holders, and
  no records, rankings or counts that can change.
- Text only, so nothing that needs a picture or a sound. A flag is described in words, and the
  description fits only one flag.
- No trick questions, no "Which of these is NOT…" and no "all of the above".
- Nothing offensive, gory or sexual, and nothing politically or religiously divisive. No alcohol
  at kids level.
- For players in Denmark and the rest of Europe, many with English as a second language: simple
  words, British spelling, and no US-only trivia. About one question in ten is Danish or Nordic.
- No song lyrics and no quotes from copyrighted works.
- The question doesn't give the answer away, and the right answer doesn't stand out by its length.
- No repeats: no two questions anywhere in the bank test the same fact, in any wording.

**Difficulty.** _Kids_ suits children of about 7–11. _Mixed_ gives a typical adult a fair
chance, like a good pub-quiz question. _Expert_ is hard but fair for an enthusiast, with no
obscure dates or facts that depend on the source.

## How it is made

Claude Code sessions write the bank one subcategory at a time.

1. **Writing.** A Sonnet agent writes 40 questions per difficulty and a reserve of 6 more per
   difficulty, from a brief with the rules above and a scope for each subcategory that keeps it
   away from its siblings.
2. **Review.** A separate Opus agent, with fresh context and told to be strict, checks every
   question and every reserve: facts, a single right answer, difficulty, the rules and the limits.
   It fixes what a small, certain change can fix and drops the rest, then refills the pool from
   the checked reserves. It also compares each file with the reviewed files for repeated facts.
3. **Repeats across files.** A last pass compares every question with every other one and drops
   one of each pair that tests the same fact.
4. **Check.** `check.mjs` checks the schema, the limits, the counts and repeats across all files.

Questions that fail review are dropped, not rewritten, so a pool can have a few fewer than 40. The
floor is 36. `writtenBy` and `checkedBy` record the models.

| Category  | Questions |
| --------- | --------: |
| History   |       712 |
| Geography |       713 |
| Science   |       714 |
| Nature    |       120 |
| **Total** | **2,259** |

## Checking

```bash
node content/question-bank/check.mjs --warnings
```

It checks every file that exists and lists the missing ones as warnings (`--complete` makes them
errors). Errors: bad fields or ids, a limit broken, a question without "?", repeated answers,
time-bound words, "NOT" questions, a pool under 36 or over 40, a missing `checkedBy`, and repeats:
the same question text anywhere after case, accents and punctuation are removed, or the same
correct answer with mostly the same words. Warnings: possible US spelling, the answer appearing in
the question, a correct answer much longer than the wrong ones, and pools under 40.
`npm run format:check` covers these files too.

## Known limits

- Facts are checked from the reviewing model's own knowledge, without looking them up. The
  in-app reports and the share of teams that answer correctly are the safety net
  ([`docs/generation.md`](../../docs/generation.md), Reports and blocking).
- Repeats of the same fact across files are found by comparing answers and words, so a few pairs
  worded very differently may remain.
