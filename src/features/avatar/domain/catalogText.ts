import { labelKey, labelOr } from '../../../core/i18n/keys.ts';

/** "Dark brown" -> "darkBrown": the key under `avatar.catalog` shared by every catalogue list that uses the same English word. */
export const catalogKey = labelKey;

/**
 * Catalogue entries (hair styles, colours, clothes, categories) are plain data with English labels. The English label is both the
 * fallback and the lookup source, so one translation covers every list that uses the word ("Round" for face and eye shapes).
 */
export function catalogLabel(label: string): string {
  return labelOr('avatar.catalog', label);
}
