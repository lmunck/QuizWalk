# Danish question bank (`da`)

Multiple-choice trivia in Danish, for walks whose quiz language is Danish
([`docs/generation.md`](../../../docs/generation.md), Quiz languages). The app's screens stay in
English; only the questions, answers and explanations are Danish. The Danish bank is **written
fresh in Danish by Claude**, not translated from the English one, so it suits Danish players
(more Danish history, places and language).

The format, the categories and the way it is made follow the English bank
([`../README.md`](../README.md)). This file says only what is different.

**What is here:** 2,831 questions in four categories, written and reviewed: History, Geography,
Nature & animals, and Words & language, six subcategories each. These are the categories a Danish
walk offers (`LANG_CATEGORIES` in `shared/src/categories.ts`).

## Files

One file per subcategory, at `da/<category>/<subcategory>.json`, with the same category and
subcategory ids as the English bank:

```json
{
  "category": "history",
  "subcategory": "middle-ages",
  "lang": "da",
  "questions": [
    {
      "id": "da.history.middle-ages.kids.01",
      "difficulty": "kids",
      "question": "Hvad sejlede vikingerne over Nordsøen i?",
      "correct": "Langskibe",
      "wrong": ["Luftballoner", "Dampskibe", "Ubåde"],
      "explanation": "Vikingernes langskibe var lange, smalle og lette, så de kunne sejle både på havet og op ad floder.",
      "writtenBy": "claude-sonnet-5-5",
      "checkedBy": "claude-opus-5-5"
    }
  ]
}
```

- `lang` is `"da"`, and every `id` starts with `da.`: `da.<category>.<subcategory>.<difficulty>.<NN>`.
- 40 questions per difficulty (at least 36), as in English. Everything else is as in English.

## Categories: the same ids, a Danish focus

The subcategories are the English ones (see the table in [`../README.md`](../README.md)). Write
for players in Denmark: where it fits the subcategory, about **a quarter** of the questions are
about Denmark or the Nordic countries, and the rest are about the world as Danes learn about it.
Some subcategories are Danish through and through:

| Subcategory               | In Danish                                                                                                                |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| history/nordic-history    | Danish and Nordic history from the Middle Ages on: kings and queens, wars, the union, Reformation, constitution, welfare |
| history/middle-ages       | Vikings and the Middle Ages, with Danish Vikings, rune stones and medieval Denmark well represented                      |
| history/twentieth-century | The 20th century, including Denmark in both world wars, the occupation and reunification with Southern Jutland           |
| geography/europe          | Europe, including Denmark, the Faroe Islands and Greenland where it fits                                                 |
| words/word-origins        | Where **Danish** words come from: Old Norse, Low German, French, English and others                                      |
| words/idioms              | **Danish** idioms, sayings and proverbs (talemåder, ordsprog): what they mean                                            |
| words/place-names         | **Danish and Nordic** place names: what the endings mean (-by, -rup, -torp, -lev, -sted), and how towns got their names  |
| words/synonyms            | **Danish** synonyms and opposites                                                                                        |
| words/writing-systems     | Alphabets and writing, including runes and the letters æ, ø and å                                                        |
| food/world-dishes         | Dishes of the world, with Danish and Nordic food as part of it                                                           |

Don't translate the English bank's questions: write new ones. A fact the English bank also asks is
fine, since the banks are separate.

## Rules: as in English, in Danish

Every rule in [`../README.md`](../README.md) "Rules for every question" holds, with these changes:

- **Danish.** Natural, modern standard Danish as Dansk Sprognævn spells it, written by a Dane
  for Danes. It must not read like a translation. Use Danish words where they exist, not
  anglicisms.
- **For players in Denmark**: Danish families, school classes and adults. _Kids_ suits Danish
  children of about 7–11.
- **Danish conventions.** Numbers as `1.000` and `3,5`; metric units; dates as "5. maj 1945";
  kings and queens as "Christian 4." and "Margrete 1."; Danish names for places that have them
  ("Rom", "Kina", "Østersøen").
- **Words that tie a fact to now** are not allowed, as in English: nuværende, i dag, i år,
  seneste, for nylig, indtil videre, stadig, regerende, rekord… The checker knows them.
- **No "IKKE" or "UNDTAGEN" questions** and no "alle/ingen af ovenstående".
- Ends with "?". The limits are the English ones: question 150 characters, answer 40,
  explanation 220. Danish runs long, so keep it short.
- Drop "About one question in ten is Danish or Nordic" and "British spelling": the Danish focus
  above replaces them.

## How it is made

As the English bank: per subcategory, a **Sonnet 5.5** agent (`claude-sonnet-5-5`) writes 40
questions per difficulty plus a reserve of 6 per difficulty, and a separate **Opus 5.5** agent
(`claude-opus-5-5`) with fresh context reviews every question strictly: the fact, a single right
answer, the difficulty, the rules, the Danish itself (natural, correctly spelled, not
translated-sounding). It fixes what a small, certain change can fix, drops the rest and refills
from the checked reserves. Then it compares each file with the other Danish files of the
category for repeated facts.

## Checking

```bash
node content/question-bank/check.mjs --lang da --warnings
node content/question-bank/check.mjs --lang da content/question-bank/da/history/*.json
```

`--draft` skips the `checkedBy` check for files not reviewed yet. The checker treats æ and ø as
"ae" and "oe" when it compares texts, and knows Danish question words, so repeats are found as
in English.
