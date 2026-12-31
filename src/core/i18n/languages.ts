/** Languages the app is translated into. Add a language here, then add its folder under `locales/`. */
export const SUPPORTED_LANGUAGES = ['tr', 'en', 'es', 'pt', 'fr', 'ru', 'ar', 'hi', 'id', 'vi', 'th'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

/** Used when the device language is not supported and the user has not chosen one. */
export const DEFAULT_LANGUAGE: Language = 'tr';

/** Names are written in their own language on purpose, so a user can always find theirs. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  tr: 'Türkçe', en: 'English', es: 'Español', pt: 'Português', fr: 'Français', ru: 'Русский', ar: 'العربية', hi: 'हिन्दी', id: 'Bahasa Indonesia', vi: 'Tiếng Việt', th: 'ไทย',
};

/** `Intl` locale used for dates, numbers and plural rules. Spanish is the neutral one of Latin America, Portuguese the one of Brazil. Arabic writes its numbers with the digits 0-9, as the games do. */
export const INTL_LOCALES: Record<Language, string> = {
  tr: 'tr-TR', en: 'en-US', es: 'es-419', pt: 'pt-BR', fr: 'fr-FR', ru: 'ru-RU', ar: 'ar-u-nu-latn', hi: 'hi-IN', id: 'id-ID', vi: 'vi-VN', th: 'th-TH',
};

/** Written from right to left: the pages are mirrored (`ReadingSide`). */
export function isRightToLeft(language: Language): boolean {
  return language === 'ar';
}

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

/** Android still calls Indonesian "in" (the old code) on some phones. */
const OLD_CODES: Record<string, string> = { in: 'id' };

/** "tr-TR" -> "tr", "EN_us" -> "en", "in-ID" -> "id", "de" -> null. */
export function matchLanguage(tag: string | null | undefined): Language | null {
  if (!tag) return null;
  const code = tag.toLowerCase().split(/[-_]/)[0]!;
  const base = OLD_CODES[code] ?? code;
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
