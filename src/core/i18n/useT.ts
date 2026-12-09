import { useCallback, useSyncExternalStore } from 'react';

import { getActiveLanguage, subscribeLanguage, translate, translateDynamic, translateOr, type Params } from './translate.ts';
import type { TKey } from './resources.ts';
import type { Language } from './languages.ts';

export type TFunction = (key: TKey, params?: Params) => string;

/**
 * Text defined at module level, where no hook can run: `{ label: (t) => t('friends.title') }`. The consumer calls it with the `t` of
 * its own component (`item.label(t)`), which also makes the component re-render when the language changes.
 */
export type TText = (t: TFunction) => string;

/** The active language, re-rendering the component when it changes. */
export function useLanguage(): Language {
  return useSyncExternalStore(subscribeLanguage, getActiveLanguage, getActiveLanguage);
}

/**
 * `const t = useT();` then `t('friends.title')`. The returned function changes identity when the language changes, so memoised
 * children and effects that depend on it refresh too.
 */
export function useT(): TFunction {
  const language = useLanguage();
  // `language` is the dependency on purpose: it gives `t` a new identity when the language changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useCallback<TFunction>((key, params) => translate(key, params), [language]);
}

/** For keys built at run time (e.g. a venue id). Prefer `useT` with a literal key. */
export function useTDynamic(): (key: string, fallback?: string, params?: Params) => string {
  const language = useLanguage();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useCallback((key, fallback, params) => (fallback === undefined ? translateDynamic(key, params) : translateOr(key, fallback, params)), [language]);
}
