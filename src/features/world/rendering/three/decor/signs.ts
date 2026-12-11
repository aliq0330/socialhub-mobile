import { translate } from '../../../../../core/i18n/translate.ts';

/** The words of the venue signs, by sign id (translated when asked, so a language change shows at once). */
const SIGN_TEXT: Readonly<Record<string, () => string>> = {
  'registrar-desk': () => translate('multiplayer.venueSigns.registrarDesk'),
  guestbook: () => translate('multiplayer.venueSigns.guestbook'),
  'photo-wall': () => translate('multiplayer.venueSigns.photoWall'),
  congrats: () => translate('multiplayer.venueSigns.congrats'),
};

/** The text of a sign in the active language, or an empty string for an id without text. */
export function signText(id: string): string {
  return SIGN_TEXT[id]?.() ?? '';
}
