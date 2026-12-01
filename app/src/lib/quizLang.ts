/**
 * The quiz language a new walk starts with (docs/languages-design.md): the first of the
 * phone's languages the app has questions in, else English. The screens stay in English.
 */
import { DEFAULT_QUIZ_LANG, isQuizLang, type QuizLang } from '@qualk/shared';
import { requireOptionalNativeModule } from 'expo';

type Localization = typeof import('expo-localization');

export function phoneQuizLang(): QuizLang {
  // Development builds from before 2026-11-30 don't have the module: English.
  if (!requireOptionalNativeModule('ExpoLocalization')) return DEFAULT_QUIZ_LANG;
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when present
  const { getLocales } = require('expo-localization') as Localization;
  for (const locale of getLocales()) {
    if (isQuizLang(locale.languageCode)) return locale.languageCode;
  }
  return DEFAULT_QUIZ_LANG;
}
