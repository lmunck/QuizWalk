# Quiz languages: Danish first, room for more

Status: **Live** · 2026-12-01 (decided and built 2026-11-30, proposal 2026-11-29). Production
has the Danish bank: 2,831 questions from 24 files, next to 10,531 English ones.

From the device test on 2026-11-29: "Quizzes will have to support multi-language in future. The
generation is only English now, and Danish should be added for now, with room for more languages
in future."

## Decisions (2026-11-30)

- **A. Quiz content only; the screens stay English.** A walk's questions, answers and
  explanations are in its quiz language. Buttons, instructions and store listings stay English.
- **B. The Danish bank is written fresh, not translated.** It suits Danish players: more Danish
  history, places and language, with the English subcategories as its frame.
- **C. Claude writes it,** in Claude Code sessions, a Sonnet writer and an Opus reviewer per
  subcategory, as for the English seed bank. Gemini isn't used for it.

## What was built

1. **A walk has a quiz language,** `lang: 'en' | 'da'` on `walks/{walkId}`; missing means
   English. C2 has **Questions in: English | Danish** above the categories. A new walk starts in
   the phone's language when the app has questions in it (expo-localization), else English; New
   route keeps the walk's. *Build it myself* takes the phone's language too, for *Swap* and
   *Suggest a question*. C4's summary line ends "· Danish questions" on a Danish walk. The rules
   allow only `en` and `da`.
2. **Bank questions carry `lang`.** Every pool query asks for one, so each language's pools are
   separate with no other change to picking, Swap, reports or the correct-rate checks. A Danish
   pool's key is `da.history.medieval.kids`; English keys are unchanged. The bank's composite
   index starts with `lang`. The English questions got `lang: 'en'` in one backfill
   (`scripts/backfill-bank-lang.ts`).
3. **Categories per language** (`LANG_CATEGORIES` in `shared/src/categories.ts`). English has
   them all; Danish has History, Geography, Nature and Words & language for now, the categories
   being written. C2 offers only those (plus Local), Auto mixes only those, and a Danish walk
   never falls back to English trivia. Add a category there when its Danish files are imported.
4. **Local questions per language.** A place has a key per language (`wikidata:Q123:da`), with
   its own `places` record, questions and background write. Danish fact questions use Danish
   patterns ("Hvilket år er Rundetårn fra?", "Hvem tegnede Amalienborg?") and fixed Danish names
   for the architectural styles. The background writer writes Danish from the Danish article
   where there is one, and the checker also fails unclear Danish. A Danish walk names places by
   their Danish Wikipedia title ("Rosenborg Slot"), one Wikidata call while naming.
5. **New route in another language** drops the walk's kept bank questions; the creator's own
   questions stay. *Swap* proposes only questions in the walk's language.
6. **Gemini top-ups fill English pools only.** The Danish pools are filled by importing the
   Claude-written files.
7. **The Danish bank's format and rules** are in `content/question-bank/da/README.md`.
   `content/question-bank/check.mjs --lang da` checks Danish files (Danish time words, "IKKE"
   questions, æ/ø in repeats), and `scripts/import-question-bank.ts --dir
   content/question-bank/da --batch claude-da-2026-11-30` imports them.

## Going live, in order

Done on 2026-12-01 in this order, from commit `f4c3ba7`, with `preview` builds started the same
day.

1. Run the backfill on production (`npx tsx scripts/backfill-bank-lang.ts --project
   qualk-a173e`). Old functions ignore the field, so this is safe at any time.
2. Deploy the indexes and wait until the new `questionBank` index is built (minutes).
3. Deploy the functions and rules. From here pool queries ask for a language.
4. Import the Danish files once they are reviewed, and list their categories in
   `LANG_CATEGORIES` if that changed.
5. New app builds (the language choice and expo-localization are in the app). Older builds make
   English walks as before.

Four Danish subcategories have no questions yet: History's everyday life, Geography's rivers,
lakes and seas, Nature's how animals live, and Words' word meanings. A walk that draws one of
them fills the gap from the category's other Danish pools, since top-ups fill English pools only.

## A third language

A new entry in `QUIZ_LANGS` and `QUIZ_LANG_LABELS` (`shared/src/langs.ts`), its categories in
`LANG_CATEGORIES`, its fact-question patterns in `functions/src/places/facts.ts`, its words in
the checker and the bank screen, a rule in `firestore.rules`, and its bank in
`content/question-bank/<lang>/`.
