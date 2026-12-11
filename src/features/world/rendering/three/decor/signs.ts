import { translate } from '../../../../../core/i18n/translate.ts';

/** The words of the venue signs, by sign id (translated when asked, so a language change shows at once). */
const SIGN_TEXT: Readonly<Record<string, () => string>> = {
  'registrar-desk': () => translate('multiplayer.venueSigns.registrarDesk'),
  guestbook: () => translate('multiplayer.venueSigns.guestbook'),
  'photo-wall': () => translate('multiplayer.venueSigns.photoWall'),
  congrats: () => translate('multiplayer.venueSigns.congrats'),
  'court-bench': () => translate('multiplayer.venueSigns.courtBench'),
  'court-clerk': () => translate('multiplayer.venueSigns.courtClerk'),
  'court-prosecution': () => translate('multiplayer.venueSigns.courtProsecution'),
  'court-defence': () => translate('multiplayer.venueSigns.courtDefence'),
  'court-witness': () => translate('multiplayer.venueSigns.courtWitness'),
  'court-motto': () => translate('multiplayer.venueSigns.courtMotto'),
  'court-door': () => translate('multiplayer.venueSigns.courtDoor'),
  'cinema-booth': () => translate('multiplayer.venueSigns.cinemaBooth'),
  'cinema-tickets': () => translate('multiplayer.venueSigns.cinemaTickets'),
  'cinema-snacks': () => translate('multiplayer.venueSigns.cinemaSnacks'),
  'cinema-exit-left': () => translate('multiplayer.venueSigns.cinemaExitLeft'),
  'cinema-exit-right': () => translate('multiplayer.venueSigns.cinemaExitRight'),
  'cinema-neon': () => translate('multiplayer.venueSigns.cinemaNeon'),
  'cafe-coffee': () => translate('multiplayer.venueSigns.cafeCoffee'),
  'cafe-sweets': () => translate('multiplayer.venueSigns.cafeSweets'),
  'cafe-neon': () => translate('multiplayer.venueSigns.cafeNeon'),
  'cafe-open': () => translate('multiplayer.venueSigns.cafeOpen'),
  'cafe-games': () => translate('multiplayer.venueSigns.cafeGames'),
  'cafe-today': () => translate('multiplayer.venueSigns.cafeToday'),
  'concert-led': () => translate('multiplayer.venueSigns.concertLed'),
  'concert-bar': () => translate('multiplayer.venueSigns.concertBar'),
  'concert-merch': () => translate('multiplayer.venueSigns.concertMerch'),
  'concert-gate': () => translate('multiplayer.venueSigns.concertGate'),
  'concert-vip': () => translate('multiplayer.venueSigns.concertVip'),
  'concert-vip-east': () => translate('multiplayer.venueSigns.concertVip'),
  'club-dj': () => translate('multiplayer.venueSigns.clubDj'),
  'club-bar': () => translate('multiplayer.venueSigns.clubBar'),
  'club-cocktails': () => translate('multiplayer.venueSigns.clubCocktails'),
  'club-night': () => translate('multiplayer.venueSigns.clubNight'),
  'club-door': () => translate('multiplayer.venueSigns.clubDoor'),
  'club-vip': () => translate('multiplayer.venueSigns.concertVip'),
  'club-vip-east': () => translate('multiplayer.venueSigns.concertVip'),
  'restaurant-welcome': () => translate('multiplayer.venueSigns.restaurantWelcome'),
  'restaurant-reservations': () => translate('multiplayer.venueSigns.restaurantReservations'),
  'restaurant-kitchen': () => translate('multiplayer.venueSigns.restaurantKitchen'),
  'restaurant-menu': () => translate('multiplayer.venueSigns.restaurantMenu'),
  'restaurant-oven': () => translate('multiplayer.venueSigns.restaurantOven'),
  'restaurant-games': () => translate('multiplayer.venueSigns.restaurantGames'),
};

/** The text of a sign in the active language, or an empty string for an id without text. */
export function signText(id: string): string {
  return SIGN_TEXT[id]?.() ?? '';
}
