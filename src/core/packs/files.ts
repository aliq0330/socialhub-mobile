/* Written by tools/packs.mjs: the packs of bundled files. Do not edit by hand. */
/* eslint-disable @typescript-eslint/no-require-imports */

/** What Metro gives for a bundled file: a number on the phone, a small object or an address on the web. */
export type PackRef = number;

/** A venue's own pack: its building and the furniture only it has. */
export const VENUE_PACKS: Readonly<Record<string, PackRef>> = {
  cafe: require('../../../assets/packs/venue-cafe.bin'),
  'cafe-evening': require('../../../assets/packs/venue-cafe-evening.bin'),
  'cafe-sunset': require('../../../assets/packs/venue-cafe-sunset.bin'),
  'cinema-hall': require('../../../assets/packs/venue-cinema-hall.bin'),
  'game-arcade': require('../../../assets/packs/venue-game-arcade.bin'),
  home: require('../../../assets/packs/venue-home.bin'),
  nightclub: require('../../../assets/packs/venue-nightclub.bin'),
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

/** assets/avatars/clothes: the plain outfit; the other garments come from the file server (src/core/online) */
export const CLOTHES_PACKS: readonly PackRef[] = [
  require('../../../assets/packs/clothes-plain.bin'),
];

/** assets/avatars/pictures: the garments and hairstyles on the creator's cards */
export const CLOTH_PICTURE_PACKS: readonly PackRef[] = [
  require('../../../assets/packs/avatar-pictures.bin'),
];

/** assets/avatars/portraits: the layers of the round pictures of people */
export const PORTRAIT_PACKS: readonly PackRef[] = [
  require('../../../assets/packs/portraits.bin'),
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

/** assets/art/store: the photographs of the game stores, one file per good. */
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
  balloons: [require('../../../assets/packs/game-balloons.bin')],
  balloonscandy: [require('../../../assets/packs/game-balloonscandy.bin')],
  balloonspirate: [require('../../../assets/packs/game-balloonspirate.bin')],
  balloonsspace: [require('../../../assets/packs/game-balloonsspace.bin')],
  cards: [require('../../../assets/packs/game-cards.bin')],
  chess: [require('../../../assets/packs/game-chess.bin')],
  copsrobbers: [require('../../../assets/packs/game-copsrobbers.bin')],
  dodgeball: [require('../../../assets/packs/game-dodgeball.bin')],
  dodgeballbeach: [require('../../../assets/packs/game-dodgeballbeach.bin')],
  dodgeballice: [require('../../../assets/packs/game-dodgeballice.bin')],
  dodgeballroof: [require('../../../assets/packs/game-dodgeballroof.bin')],
  dragon: [require('../../../assets/packs/game-dragon.bin')],
  dragonclock: [require('../../../assets/packs/game-dragonclock.bin')],
  dragonkraken: [require('../../../assets/packs/game-dragonkraken.bin')],
  dragontemple: [require('../../../assets/packs/game-dragontemple.bin')],
  giantball: [require('../../../assets/packs/game-giantball.bin')],
  giantballharbor: [require('../../../assets/packs/game-giantballharbor.bin')],
  giantballmoon: [require('../../../assets/packs/game-giantballmoon.bin')],
  hockeylake: [require('../../../assets/packs/game-hockeylake.bin')],
  hockeyorbit: [require('../../../assets/packs/game-hockeyorbit.bin')],
  hockeydeep: [require('../../../assets/packs/game-hockeydeep.bin')],
  giantballwinter: [require('../../../assets/packs/game-giantballwinter.bin')],
  headballroof: [require('../../../assets/packs/game-headballroof.bin')],
  headballsnow: [require('../../../assets/packs/game-headballsnow.bin')],
  headballstreet: [require('../../../assets/packs/game-headballstreet.bin')],
  hideseek: [require('../../../assets/packs/game-hideseek.bin')],
  hideseekmuseum: [require('../../../assets/packs/game-hideseekmuseum.bin')],
  hideseektoyshop: [require('../../../assets/packs/game-hideseektoyshop.bin')],
  korebe: [require('../../../assets/packs/game-korebe.bin')],
  rooms: [require('../../../assets/packs/game-rooms.bin')],
  starship: [require('../../../assets/packs/game-starship.bin')],
  starshippolar: [require('../../../assets/packs/game-starshippolar.bin')],
  starshipsubmarine: [require('../../../assets/packs/game-starshipsubmarine.bin')],
  textures: [require('../../../assets/packs/game-textures.bin')],
  small: [require('../../../assets/packs/game-small.bin')],
} satisfies Readonly<Record<string, readonly PackRef[]>>;
