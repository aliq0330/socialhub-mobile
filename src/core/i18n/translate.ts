import { DEFAULT_LANGUAGE, INTL_LOCALES, type Language } from './languages.ts';
import { resources, type TKey } from './resources.ts';

/**
 * The translation engine. Pure TypeScript (no React, no storage) so engines, services and unit tests can use it.
 *
 * Message syntax:
 *  - parameters: `Hello {{name}}`
 *  - plurals: `count` selects `key_one` / `key_other` (the language's own plural rules, via Intl.PluralRules);
 *    a language without a matching form falls back to `key_other`.
 */
export type Params = Record<string, string | number>;

type Flat = Map<string, string>;

function flatten(node: unknown, prefix: string, out: Flat): Flat {
  if (typeof node === 'string') {
    out.set(prefix, node);
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) flatten(value, prefix ? `${prefix}.${key}` : key, out);
  }
  return out;
}

const flat = new Map<Language, Flat>();
function table(language: Language): Flat {
  let t = flat.get(language);
  if (!t) {
    t = flatten(resources[language], '', new Map());
    flat.set(language, t);
  }
  return t;
}

/** Every full message key of a language, including plural suffixes. Used by the validation tests. */
export function allMessageKeys(language: Language): string[] {
  return [...table(language).keys()];
}

export function rawMessage(language: Language, key: string): string | undefined {
  return table(language).get(key);
}

let active: Language = DEFAULT_LANGUAGE;
const listeners = new Set<() => void>();

export function getActiveLanguage(): Language {
  return active;
}

export function setActiveLanguage(language: Language): void {
  if (language === active) return;
  active = language;
  for (const listener of listeners) listener();
}

export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const pluralRules = new Map<Language, Intl.PluralRules>();
function pluralCategory(language: Language, count: number): string {
  try {
    let rules = pluralRules.get(language);
    if (!rules) {
      rules = new Intl.PluralRules(INTL_LOCALES[language]);
      pluralRules.set(language, rules);
    }
    return rules.select(count);
  } catch {
    // Engines without Intl.PluralRules: both supported languages use "one" for exactly 1 and "other" otherwise.
    return count === 1 ? 'one' : 'other';
  }
}

export function interpolate(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (match, name: string) => {
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

/** `{{name}}` placeholders of a message, for the parameter-parity validation. */
export function placeholdersOf(template: string): string[] {
  return [...template.matchAll(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g)].map((m) => m[1]!).sort();
}

function lookup(language: Language, key: string, params?: Params): string | undefined {
  const t = table(language);
  const direct = t.get(key);
  if (direct !== undefined) return interpolate(direct, params);
  if (params && typeof params.count === 'number') {
    const form = t.get(`${key}_${pluralCategory(language, params.count)}`) ?? t.get(`${key}_other`);
    if (form !== undefined) return interpolate(form, params);
  }
  return undefined;
}

/**
 * Translates a key in the active language. A key that is missing in the active language falls back to English;
 * a key missing everywhere returns the key itself (visible, so it is noticed). The validation test makes sure neither happens.
 */
export function translate(key: TKey, params?: Params): string {
  return translateDynamic(key, params);
}

/** Same as `translate` for keys built at run time, e.g. `venues.types.${id}.name`. */
export function translateDynamic(key: string, params?: Params): string {
  return lookup(active, key, params) ?? lookup('en', key, params) ?? key;
}

/** Same as `translateDynamic` but in an explicit language (formatters that take a `language` argument). */
export function translateIn(language: Language, key: string, params?: Params): string {
  return lookup(language, key, params) ?? lookup('en', key, params) ?? key;
}

/** For text that may be registered by a plug-in without a translation: use the key if it exists, else the supplied fallback. */
export function translateOr(key: string, fallback: string, params?: Params): string {
  return lookup(active, key, params) ?? lookup('en', key, params) ?? interpolate(fallback, params);
}

/** `translateOr` in an explicit language. */
export function translateOrIn(language: Language, key: string, fallback: string, params?: Params): string {
  return lookup(language, key, params) ?? lookup('en', key, params) ?? interpolate(fallback, params);
}

export function hasMessage(key: string): boolean {
  return table('en').has(key) || table('en').has(`${key}_other`);
}
