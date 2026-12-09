import { isLanguage, type Language } from './languages.ts';

/** What the device remembers about the user's explicit choice (null = following the device language). */
export interface LocalLanguageChoice {
  chosen: Language | null;
  chosenAt: string | null;
}

/** What the signed-in account stores in `user_settings`. `chosenAt` is null when the account never chose. */
export interface RemoteLanguageChoice {
  language: string;
  chosenAt: string | null;
}

export type LanguageSyncAction =
  | { kind: 'none' }
  /** Take the account's language on this device. */
  | { kind: 'adopt'; language: Language; chosenAt: string }
  /** Save this device's explicit choice to the account. */
  | { kind: 'upload'; language: Language; chosenAt: string };

function time(value: string | null | undefined): number {
  if (!value) return Number.NaN;
  return Date.parse(value);
}

/**
 * Conflict rules after sign-in (documented in docs/I18N-ARCHITECTURE.md):
 *  1. An explicit choice always beats a default. The plain device language is NEVER written to the account.
 *  2. Account has a choice, device has none  -> the device adopts the account's language (same language on every device).
 *  3. Device has a choice, account has none  -> upload it (a choice made before signing in is kept).
 *  4. Both have a choice and they differ     -> the newer choice (by time) wins.
 *  5. Same language on both sides            -> nothing to do.
 */
export function reconcileLanguage(local: LocalLanguageChoice, remote: RemoteLanguageChoice): LanguageSyncAction {
  const remoteChosen = remote.chosenAt !== null && isLanguage(remote.language);
  const localChosen = local.chosen !== null && isLanguage(local.chosen);

  if (!remoteChosen && !localChosen) return { kind: 'none' };
  if (remoteChosen && !localChosen) return { kind: 'adopt', language: remote.language as Language, chosenAt: remote.chosenAt as string };
  if (!remoteChosen && localChosen) return { kind: 'upload', language: local.chosen as Language, chosenAt: local.chosenAt ?? new Date(0).toISOString() };

  // Both sides chose.
  if (local.chosen === remote.language) return { kind: 'none' };
  const l = time(local.chosenAt);
  const r = time(remote.chosenAt);
  // An unreadable local time loses: the account's value is the safer, shared one.
  if (!Number.isNaN(l) && (Number.isNaN(r) || l > r)) {
    return { kind: 'upload', language: local.chosen as Language, chosenAt: local.chosenAt as string };
  }
  return { kind: 'adopt', language: remote.language as Language, chosenAt: remote.chosenAt as string };
}
