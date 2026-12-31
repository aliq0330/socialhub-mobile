import { en } from './locales/en/index.ts';
import { es } from './locales/es/index.ts';
import { id } from './locales/id/index.ts';
import { pt } from './locales/pt/index.ts';
import { tr } from './locales/tr/index.ts';
import type { Language } from './languages.ts';

export const resources: Record<Language, unknown> = { en, tr, es, pt, id };

type Leaf<T> = T extends string ? '' : never;
type Join<K extends string, R extends string> = R extends '' ? K : `${K}.${R}`;
type Paths<T> = T extends string
  ? ''
  : { [K in keyof T & string]: Join<K, Paths<T[K]>> }[keyof T & string];

/** `fooCount_one` / `fooCount_other` are one message, `fooCount`. */
type StripPlural<K extends string> = K extends `${infer B}_${'zero' | 'one' | 'two' | 'few' | 'many' | 'other'}` ? B : K;

/** Every valid translation key, derived from the English files, e.g. `'friends.title'`. A typo is a compile error. */
export type TKey = StripPlural<Paths<typeof en>> | Paths<typeof en>;
export type { Leaf };
