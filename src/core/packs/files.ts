/* Written by tools/packs.mjs: the packs of bundled files. Do not edit by hand. */
/* eslint-disable @typescript-eslint/no-require-imports */

/** What Metro gives for a bundled file: a number on the phone, a small object or an address on the web. */
export type PackRef = number;

/** A venue's own pack: its building and the furniture only it has. */
export const VENUE_PACKS: Readonly<Record<string, PackRef>> = {
  beach: require('../../../assets/packs/venue-beach.bin'),
  cafe: require('../../../assets/packs/venue-cafe.bin'),
  'cinema-hall': require('../../../assets/packs/venue-cinema-hall.bin'),
  'concert-arena': require('../../../assets/packs/venue-concert-arena.bin'),
  courtroom: require('../../../assets/packs/venue-courtroom.bin'),
  festival: require('../../../assets/packs/venue-festival.bin'),
  'game-arcade': require('../../../assets/packs/venue-game-arcade.bin'),
  home: require('../../../assets/packs/venue-home.bin'),
  'hotel-lobby': require('../../../assets/packs/venue-hotel-lobby.bin'),
  nightclub: require('../../../assets/packs/venue-nightclub.bin'),
  park: require('../../../assets/packs/venue-park.bin'),
  'park-evening': require('../../../assets/packs/venue-park-evening.bin'),
  restaurant: require('../../../assets/packs/venue-restaurant.bin'),
  'shopping-mall': require('../../../assets/packs/venue-shopping-mall.bin'),
  stadium: require('../../../assets/packs/venue-stadium.bin'),
  'wedding-registry-office': require('../../../assets/packs/venue-wedding-registry-office.bin'),
};

/** Surfaces, paintings and skies, and the furniture that several venues use (assets/venues). */
export const SHARED_VENUE_PACKS: readonly PackRef[] = [
  require('../../../assets/packs/venues-1.bin'),
  require('../../../assets/packs/venues-2.bin'),
  require('../../../assets/packs/venues-3.bin'),
  require('../../../assets/packs/venues-4.bin'),
  require('../../../assets/packs/venues-5.bin'),
  require('../../../assets/packs/venues-6.bin'),
];

/** assets/avatars/clothes */
export const CLOTHES_PACKS: readonly PackRef[] = [
  require('../../../assets/packs/clothes-1.bin'),
  require('../../../assets/packs/clothes-2.bin'),
  require('../../../assets/packs/clothes-3.bin'),
  require('../../../assets/packs/clothes-4.bin'),
  require('../../../assets/packs/clothes-5.bin'),
  require('../../../assets/packs/clothes-6.bin'),
  require('../../../assets/packs/clothes-7.bin'),
  require('../../../assets/packs/clothes-8.bin'),
  require('../../../assets/packs/clothes-9.bin'),
  require('../../../assets/packs/clothes-10.bin'),
];

/** assets/racing (the menu pictures are ordinary files) */
export const RACING_PACKS: readonly PackRef[] = [
  require('../../../assets/packs/racing-1.bin'),
  require('../../../assets/packs/racing-canyon.bin'),
  require('../../../assets/packs/racing-city.bin'),
  require('../../../assets/packs/racing-coast.bin'),
  require('../../../assets/packs/racing-desert.bin'),
  require('../../../assets/packs/racing-forest.bin'),
  require('../../../assets/packs/racing-neo.bin'),
  require('../../../assets/packs/racing-worlds.bin'),
];

/** assets/homes: furniture, surfaces and small pictures of the home builder. Some of its furniture is in the venues' packs. */
export const HOMES_PACKS: readonly PackRef[] = [
  require('../../../assets/packs/homes-1.bin'),
  require('../../../assets/packs/homes-2.bin'),
  require('../../../assets/packs/homes-3.bin'),
  require('../../../assets/packs/homes-4.bin'),
  require('../../../assets/packs/homes-5.bin'),
  require('../../../assets/packs/homes-6.bin'),
  require('../../../assets/packs/homes-7.bin'),
  require('../../../assets/packs/homes-8.bin'),
  require('../../../assets/packs/homes-9.bin'),
  require('../../../assets/packs/homes-10.bin'),
  require('../../../assets/packs/homes-11.bin'),
  require('../../../assets/packs/homes-12.bin'),
];
/** The small pictures of the furniture, surfaces and designs, for the lists. */
export const HOMES_PICTURES: readonly PackRef[] = [
  require('../../../assets/packs/homes-pictures.bin'),
];

/** assets/art/store: the photographs of the game stores, one sheet per counter. */
export const STORE_PACKS: readonly PackRef[] = [
  require('../../../assets/packs/store-1.bin'),
  require('../../../assets/packs/store-2.bin'),
  require('../../../assets/packs/store-3.bin'),
  require('../../../assets/packs/store-4.bin'),
  require('../../../assets/packs/store-5.bin'),
  require('../../../assets/packs/store-6.bin'),
];

/** assets/games/headball: the body and the heads (the ball is an ordinary file) */
export const HEADBALL_PACKS: readonly PackRef[] = [
  require('../../../assets/packs/headball.bin'),
];

/** assets/games/<game>: everything of the game but its sounds */
export const GAME_PACKS = {
  cards: [require('../../../assets/packs/game-cards.bin')],
  chess: [require('../../../assets/packs/game-chess.bin')],
  copsrobbers: [require('../../../assets/packs/game-copsrobbers.bin')],
  dodgeball: [require('../../../assets/packs/game-dodgeball.bin')],
  dragon: [require('../../../assets/packs/game-dragon.bin')],
  giantball: [require('../../../assets/packs/game-giantball.bin')],
  hideseek: [require('../../../assets/packs/game-hideseek.bin')],
  korebe: [require('../../../assets/packs/game-korebe.bin')],
  rooms: [require('../../../assets/packs/game-rooms.bin')],
  starship: [require('../../../assets/packs/game-starship.bin')],
  textures: [require('../../../assets/packs/game-textures.bin')],
  small: [require('../../../assets/packs/game-small.bin')],
} satisfies Readonly<Record<string, readonly PackRef[]>>;

/** assets/nightfall: models, surfaces and maps (sounds and the pictures of the menu are ordinary files) */
export const NIGHTFALL_PACKS: readonly PackRef[] = [
  require('../../../assets/packs/nightfall.bin'),
  require('../../../assets/packs/nightfall-bazaar.bin'),
  require('../../../assets/packs/nightfall-glacier.bin'),
];
