/** Languages the app is translated into. Add a language here, then add its folder under `locales/`. */
export const SUPPORTED_LANGUAGES = ['tr', 'en'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

/** Used when the device language is not supported and the user has not chosen one. */
export const DEFAULT_LANGUAGE: Language = 'tr';

/** Names are written in their own language on purpose, so a user can always find theirs. */
export const LANGUAGE_NAMES: Record<Language, string> = { tr: 'Türkçe', en: 'English' };

/** `Intl` locale used for dates, numbers and plural rules. */
export const INTL_LOCALES: Record<Language, string> = { tr: 'tr-TR', en: 'en-US' };

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

/** "tr-TR" -> "tr", "EN_us" -> "en", "de" -> null. */
export function matchLanguage(tag: string | null | undefined): Language | null {
  if (!tag) return null;
  const base = tag.toLowerCase().split(/[-_]/)[0];
  return isLanguage(base) ? base : null;
}

/**
 * Which language the app starts in.
 * Priority: (1) the user's explicit choice, (2) the first supported device language, (3) Turkish.
 */
export function resolveInitialLanguage(input: { chosen: Language | null; deviceLocales: readonly string[] }): Language {
  if (input.chosen && isLanguage(input.chosen)) return input.chosen;
  for (const tag of input.deviceLocales) {
    const match = matchLanguage(tag);
    if (match) return match;
  }
  return DEFAULT_LANGUAGE;
}

/** What a device remembers between app starts: only the explicit choice (never the default that was merely followed). */
export interface StoredLanguageChoice {
  chosen: Language | null;
  chosenAt: string | null;
}

/** Reads a stored value defensively (older/corrupt data is ignored) and decides the language to show now. */
export function restoreLanguage(stored: unknown, deviceLocales: readonly string[]): { choice: StoredLanguageChoice; language: Language } {
  const raw = stored && typeof stored === 'object' ? (stored as Partial<Record<keyof StoredLanguageChoice, unknown>>) : {};
  const chosen = isLanguage(raw.chosen) ? raw.chosen : null;
  const chosenAt = chosen && typeof raw.chosenAt === 'string' ? raw.chosenAt : null;
  return { choice: { chosen, chosenAt }, language: resolveInitialLanguage({ chosen, deviceLocales }) };
}
