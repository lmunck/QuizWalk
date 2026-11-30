# Quiz languages: Danish first, room for more

Status: **Proposal** · 2026-11-29 · needs the three decisions at the end before any building

From the device test on 2026-11-29: "Quizzes will have to support multi-language in future. The
generation is only English now, and Danish should be added for now, with room for more languages
in future."

## Where things are today

- **The bank** holds 10,429 active questions, all English. A pool is
  `category.subcategory.difficulty`, and nothing records a language.
- **Local questions** are written per place from Wikipedia: the English article where there is
  one, otherwise the local one. The questions are always in English.
- **The app's screens** are all English. Strings are written in the components, with no
  translation library.
- **Words & language** is about English words ("where English words come from"). It can't be
  translated; Danish needs its own subcategories there.

## Proposal

1. **A walk has a quiz language** (`lang`, `'en'` or `'da'` to begin with). C2 gets a language
   choice beside the categories, defaulting to the phone's language when it is one we have, else
   English. It is set once per walk; players see the walk in its language.
2. **Bank questions carry `lang`.** Pools become `lang.category.subcategory.difficulty`. Every
   existing question is `'en'`. Picking, Swap, top-ups, reports and the correct-rate checks work
   per language with no other change, since each language's questions are their own documents.
3. **The Danish bank starts as a translation of the English one**, made the way the seed bank was:
   one model translates, a different one reviews that the Danish reads naturally and the fact
   still holds. Questions that only work in English (puns, spelling, English word origins) are
   dropped, not translated. Danish Words & language subcategories are written fresh.
4. **Local questions are written in the walk's language**, preferring that language's Wikipedia
   article. Danish Wikipedia is often the better source for Danish places anyway. A place stores
   its questions per language.
5. **The language list is typed code in `shared/`**, like the categories, so a third language is
   a new entry, its bank and (if decision A says so) its screen texts.

## Decisions for you

- **A. Quiz content only, or the app's screens in Danish too?** Content only is the smaller job,
  but a Danish walk then has English buttons and instructions around Danish questions. Screens
  too means moving every string into a translation file (mechanical, but it touches most files),
  and the store listings in two languages.
- **B. Translate the English bank, or write Danish questions fresh?** Translating is faster and
  gives Danish the same coverage at once. Writing fresh fits Danish players better (more Danish
  history and geography) but takes as long as the English bank did. A middle way: translate now,
  and add Danish-only subcategories over time.
- **C. Who does the work?** The Claude-written seed bank took a night and stopped at the usage
  limit after 2,166 questions. Translating is cheaper than writing, but 10,000 questions with a
  review pass is still several sessions. Gemini could do it in one run for a few dollars, but you
  asked not to use Gemini at volume.
