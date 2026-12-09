import { translateOr } from './translate.ts';

/** "Dark brown" -> "darkBrown", "Judge’s bench" -> "judgeSBench": the key leaf for text that is data with an English label. */
export function labelKey(label: string): string {
  return label
    .replace(/[^A-Za-z0-9]+(.)?/g, (_m, c: string | undefined) => (c ? c.toUpperCase() : ''))
    .replace(/^./, (c) => c.toLowerCase());
}

/** Label of a data entry in the active language: `<namespace>.<labelKey>`; the English label is the fallback. */
export function labelOr(namespace: string, label: string): string {
  return translateOr(`${namespace}.${labelKey(label)}`, label);
}
