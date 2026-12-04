/**
 * Quiz languages (docs/languages-design.md, decided 2026-11-30). A walk's questions, answers and
 * explanations are in its quiz language; the app's screens stay in English. Each language has
 * its own question bank and its own questions about places. A third language is a new entry
 * here, its categories in LANG_CATEGORIES (categories.ts) and its bank.
 */
export type QuizLang = 'en' | 'da';

export const QUIZ_LANGS: readonly QuizLang[] = ['en', 'da'];

/** Names in the (English) screens. */
export const QUIZ_LANG_LABELS: Record<QuizLang, string> = { en: 'English', da: 'Danish' };

export const DEFAULT_QUIZ_LANG: QuizLang = 'en';

export function isQuizLang(x: unknown): x is QuizLang {
  return typeof x === 'string' && (QUIZ_LANGS as readonly string[]).includes(x);
}

/** A walk's quiz language. Walks from before languages have none and are English. */
export function quizLangOf(walk: { lang?: unknown } | undefined): QuizLang {
  return isQuizLang(walk?.lang) ? walk.lang : DEFAULT_QUIZ_LANG;
}

/** The quiz language to suggest for the phone's language ("da-DK" → Danish), else English. */
export function quizLangForLocale(languageTag: string | null | undefined): QuizLang {
  const code = (languageTag ?? '').toLowerCase().split(/[-_]/)[0];
  return isQuizLang(code) ? code : DEFAULT_QUIZ_LANG;
}
