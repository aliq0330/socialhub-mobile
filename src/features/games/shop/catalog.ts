import type { IconName } from '@/shared/components';
import type { Rarity } from '@/features/rewards/public';

/**
 * What every game sells, in the order of its counters. The SERVER owns the goods, the prices and the rules (`game_items`, migration
 * 20270104000000, new games in the later ones); this list is what the app can draw: a value here is a palette in `games/<id>/skins.ts`, its item id is
 * `<game>_<slot>_<value>` (`skinItemId`). The test `shop/__tests__/catalog.test.ts` keeps list, palettes, texts and SQL equal.
 */
export interface ShopSlot {
  slot: string;
  icon: IconName;
  /** Value -> how rare it is. The free looks are not listed: they are in the game's settings. */
  items: Readonly<Record<string, Rarity>>;
}

export interface ShopDef {
  slots: readonly ShopSlot[];
  /** Owning these three (slot_value) gives the collector's badge, or in Okey the last look of the shop. */
  set: readonly [string, string, string];
  /** Looks no coin buys, and what gives them: a level of the game, an achievement in it, or the set. */
  earned: Readonly<Record<string, 'level' | 'achievement' | 'set'>>;
}

/** Coins by rarity: one table for all games, so a rare look costs the same everywhere. */
export const PRICES: Readonly<Record<Rarity, number>> = { common: 100, rare: 240, epic: 520, legendary: 1200 };

export const SHOPS: Readonly<Record<string, ShopDef>> = {
  chess: {
    slots: [
      { slot: 'board', icon: 'grid', items: { sapphire: 'rare', rose: 'rare', emerald: 'epic', onyx: 'epic', royal: 'legendary' } },
      { slot: 'pieces', icon: 'trophy', items: { jade: 'rare', ruby: 'rare', sapphire: 'epic', rosegold: 'epic', gold: 'legendary' } },
      { slot: 'table', icon: 'cube-outline', items: { ebony: 'common', midnight: 'common', emerald: 'rare' } },
    ],
    set: ['board_royal', 'pieces_gold', 'victory_knights'],
    earned: { board_rose: 'level', pieces_sapphire: 'achievement' },
  },
  backgammon: {
    slots: [
      { slot: 'board', icon: 'grid', items: { ebony: 'rare', rose: 'rare', jade: 'epic', lapis: 'epic', royal: 'legendary' } },
      { slot: 'men', icon: 'disc', items: { jade: 'rare', ruby: 'rare', obsidian: 'epic', gold: 'legendary' } },
      { slot: 'dice', icon: 'dice', items: { ruby: 'common', midnight: 'rare', gold: 'epic' } },
      { slot: 'table', icon: 'cube-outline', items: { ebony: 'common', midnight: 'common', emerald: 'rare' } },
    ],
    set: ['board_royal', 'men_gold', 'dice_gold'],
    earned: { board_rose: 'level', men_obsidian: 'achievement' },
  },
  ludo: {
    slots: [
      { slot: 'board', icon: 'grid', items: { mint: 'rare', desert: 'rare', galaxy: 'epic', neon: 'epic', royal: 'legendary' } },
      { slot: 'pawn', icon: 'person', items: { bell: 'rare', rocket: 'epic', queen: 'legendary' } },
      { slot: 'dice', icon: 'dice', items: { ruby: 'common', midnight: 'rare', gold: 'epic' } },
      { slot: 'table', icon: 'cube-outline', items: { ebony: 'common', midnight: 'common', emerald: 'rare' } },
    ],
    set: ['board_royal', 'pawn_queen', 'dice_gold'],
    earned: { board_mint: 'level', pawn_rocket: 'achievement' },
  },
  hockey: {
    slots: [
      { slot: 'table', icon: 'snow', items: { candy: 'rare', toxic: 'epic', lava: 'epic', royal: 'legendary' } },
      { slot: 'color', icon: 'palette', items: { cyan: 'common', violet: 'common', coral: 'common', white: 'rare', lime: 'rare' } },
      { slot: 'mallet', icon: 'disc', items: { dome: 'rare', star: 'epic', gear: 'rare', ufo: 'epic', crystal: 'legendary' } },
      { slot: 'puck', icon: 'stop', items: { record: 'common', donut: 'rare', coin: 'epic', melon: 'legendary' } },
      { slot: 'tail', icon: 'flame', items: { mint: 'common', fire: 'rare', rainbow: 'epic', stars: 'legendary' } },
      { slot: 'flash', icon: 'bulb', items: { ice: 'common', sun: 'rare', disco: 'epic', aurora: 'legendary' } },
    ],
    set: ['table_royal', 'mallet_star', 'color_lime'],
    earned: { table_candy: 'level', mallet_star: 'achievement' },
  },
  headball: {
    slots: [
      { slot: 'head', icon: 'happy', items: { party: 'common', bunny: 'rare', viking: 'epic', robot: 'epic', crown: 'legendary' } },
      { slot: 'shirt', icon: 'shirt', items: { orange: 'common', pink: 'common', turquoise: 'common', black: 'rare', gold: 'epic' } },
      { slot: 'stadium', icon: 'globe', items: { beach: 'rare', neon: 'epic', volcano: 'legendary' } },
      { slot: 'goal', icon: 'grid', items: { sea: 'common', candy: 'rare', neon: 'epic', gold: 'legendary' } },
      { slot: 'trace', icon: 'flame', items: { berry: 'common', ice: 'rare', rainbow: 'epic', comet: 'legendary' } },
    ],
    set: ['head_crown', 'stadium_volcano', 'shirt_gold'],
    earned: { head_viking: 'achievement', stadium_beach: 'level' },
  },
  hoops: {
    slots: [
      { slot: 'court', icon: 'basketball', items: { beach: 'rare', galaxy: 'epic', royal: 'legendary' } },
      { slot: 'ball', icon: 'disc', items: { ice: 'rare', watermelon: 'rare', lava: 'epic', galaxy: 'epic', gold: 'legendary' } },
      { slot: 'net', icon: 'grid', items: { ocean: 'common', fire: 'common', neon: 'rare', gold: 'epic' } },
    ],
    set: ['court_royal', 'ball_gold', 'net_gold'],
    earned: { court_beach: 'level', net_gold: 'achievement' },
  },
  pool: {
    slots: [
      { slot: 'cloth', icon: 'grid', items: { teal: 'common', rose: 'rare', violet: 'rare', black: 'epic', gold: 'legendary' } },
      { slot: 'wood', icon: 'cube-outline', items: { rosewood: 'rare', carbon: 'epic', gold: 'legendary' } },
      { slot: 'cue', icon: 'pencil', items: { ice: 'rare', rose: 'rare', dragon: 'epic', royal: 'legendary' } },
    ],
    set: ['cloth_gold', 'wood_gold', 'cue_royal'],
    earned: { cloth_rose: 'level', cue_dragon: 'achievement' },
  },
  golf: {
    slots: [
      { slot: 'time', icon: 'sun', items: { dawn: 'rare', desert: 'rare', aurora: 'epic', candyland: 'legendary' } },
      { slot: 'wall', icon: 'grid', items: { neon: 'rare', marble: 'epic', gold: 'legendary' } },
      { slot: 'ball', icon: 'disc', items: { lime: 'common', pink: 'common', sky: 'common', lava: 'rare', gold: 'epic', galaxy: 'epic' } },
    ],
    set: ['time_candyland', 'wall_gold', 'ball_gold'],
    earned: { time_dawn: 'level', ball_gold: 'achievement' },
  },
  korebe: {
    slots: [
      { slot: 'band', icon: 'eye-off', items: { teal: 'common', violet: 'common', night: 'rare', rose: 'rare', gold: 'legendary' } },
      { slot: 'lantern', icon: 'sun', items: { rose: 'rare', turquoise: 'rare', emerald: 'epic', violet: 'epic', ruby: 'legendary' } },
    ],
    set: ['band_gold', 'lantern_violet', 'lantern_ruby'],
    earned: { band_rose: 'level', lantern_emerald: 'achievement' },
  },
  battleship: {
    slots: [
      { slot: 'sea', icon: 'water', items: { tropic: 'rare', aurora: 'epic', lava: 'epic', treasure: 'legendary' } },
      { slot: 'fleet', icon: 'boat', items: { crimson: 'rare', desert: 'rare', stealth: 'epic', pirate: 'epic', gold: 'legendary' } },
    ],
    set: ['sea_treasure', 'fleet_gold', 'victory_anchors'],
    earned: { sea_tropic: 'level', fleet_stealth: 'achievement' },
  },
  categories: {
    slots: [
      { slot: 'paper', icon: 'document', items: { mint: 'common', rose: 'common', sky: 'rare', parchment: 'epic', gold: 'legendary' } },
      { slot: 'ink', icon: 'pencil', items: { teal: 'common', pink: 'common', orange: 'rare', galaxy: 'epic', gold: 'legendary' } },
    ],
    set: ['paper_gold', 'ink_gold', 'victory_planes'],
    earned: { paper_sky: 'level', ink_galaxy: 'achievement' },
  },
  sketch: {
    slots: [
      { slot: 'paper', icon: 'document', items: { stars: 'common', music: 'common', comic: 'rare', hearts: 'rare', royal: 'epic' } },
      { slot: 'easel', icon: 'palette', items: { ebony: 'rare', mint: 'rare', rose: 'rare', neon: 'epic', gold: 'legendary' } },
    ],
    set: ['paper_royal', 'easel_gold', 'victory_brushes'],
    earned: { paper_comic: 'level', easel_neon: 'achievement' },
  },
  vampire: {
    slots: [
      { slot: 'scene', icon: 'home', items: { harbor: 'rare', graveyard: 'epic', mountain: 'legendary' } },
      { slot: 'moon', icon: 'moon', items: { emerald: 'rare', violet: 'rare', crystal: 'epic', eclipse: 'legendary' } },
      { slot: 'card', icon: 'albums', items: { bats: 'rare', roses: 'rare', gothic: 'epic', gold: 'legendary' } },
    ],
    set: ['scene_mountain', 'moon_eclipse', 'card_gold'],
    earned: { scene_harbor: 'level', card_gothic: 'achievement' },
  },
  bowling: {
    slots: [
      { slot: 'hall', icon: 'sparkles', items: { candy: 'rare', galaxy: 'epic', royal: 'legendary' } },
      { slot: 'ball', icon: 'disc', items: { planet: 'common', watermelon: 'rare', lava: 'epic', galaxy: 'epic', gold: 'legendary' } },
      { slot: 'pins', icon: 'trophy', items: { wood: 'common', candy: 'common', neon: 'rare', gold: 'epic' } },
    ],
    set: ['hall_royal', 'ball_gold', 'pins_gold'],
    earned: { hall_candy: 'level', pins_gold: 'achievement' },
  },
  colorstorm: {
    slots: [
      { slot: 'pack', icon: 'palette', items: { candy: 'rare', neon: 'epic', gems: 'epic', gold: 'legendary' } },
      { slot: 'cover', icon: 'copy', items: { aurora: 'common', rose: 'common', dragon: 'rare', cosmos: 'epic' } },
      { slot: 'weather', icon: 'sparkles', items: { aurora: 'rare', volcano: 'epic', skyland: 'legendary' } },
    ],
    set: ['pack_gold', 'cover_dragon', 'weather_skyland'],
    earned: { weather_aurora: 'level', cover_cosmos: 'achievement' },
  },
  forbidden: {
    slots: [
      { slot: 'poster', icon: 'copy', items: { mint: 'common', neon: 'rare', space: 'epic', gold: 'legendary' } },
      { slot: 'stamp', icon: 'close', items: { boom: 'common', sheriff: 'rare', royal: 'epic' } },
      { slot: 'stage', icon: 'mic', items: { beach: 'rare', theatre: 'epic', moon: 'legendary' } },
    ],
    set: ['poster_gold', 'stamp_sheriff', 'stage_moon'],
    earned: { stage_beach: 'level', stamp_royal: 'achievement' },
  },
  copsrobbers: {
    slots: [
      { slot: 'jersey', icon: 'shirt', items: { cherry: 'common', bee: 'common', ocean: 'rare', mint: 'rare', candy: 'epic', royal: 'legendary' } },
      { slot: 'cap', icon: 'shield', items: { white: 'common', forest: 'rare', crimson: 'rare', sky: 'epic', black: 'legendary' } },
      { slot: 'sack', icon: 'bag', items: { velvet: 'common', night: 'rare', patch: 'rare', pink: 'epic', gold: 'legendary' } },
      { slot: 'smoke', icon: 'cloud', items: { violet: 'common', toxic: 'rare', rose: 'rare', sea: 'epic', fire: 'legendary' } },
      { slot: 'wave', icon: 'megaphone', items: { lime: 'common', ice: 'common', violet: 'rare', sunset: 'epic', gold: 'legendary' } },
    ],
    set: ['jersey_royal', 'sack_gold', 'wave_gold'],
    earned: { jersey_ocean: 'level', cap_crimson: 'achievement' },
  },
  balloons: {
    slots: [
      { slot: 'balloon', icon: 'balloon', items: { stripes: 'common', dots: 'common', chevron: 'rare', stars: 'rare', hearts: 'epic', swirl: 'epic', foil: 'legendary' } },
      { slot: 'gun', icon: 'color-wand', items: { mint: 'common', cherry: 'rare', ocean: 'rare', royal: 'epic', gold: 'legendary' } },
      { slot: 'sky', icon: 'cloud', items: { morning: 'rare', sunset: 'rare', candy: 'epic', night: 'epic' } },
      { slot: 'burst', icon: 'sparkles', items: { confetti: 'common', snow: 'rare', petals: 'epic', coins: 'legendary' } },
      { slot: 'trail', icon: 'rocket', items: { breeze: 'common', bubbles: 'rare', stardust: 'epic', rainbow: 'legendary' } },
    ],
    set: ['balloon_foil', 'gun_gold', 'burst_coins'],
    earned: { gun_ocean: 'level', balloon_swirl: 'achievement' },
  },
  giantball: {
    slots: [
      { slot: 'ball', icon: 'football', items: { beach: 'common', lava: 'rare', toxic: 'rare', mars: 'rare', candy: 'epic', disco: 'epic', planet: 'epic', gold: 'legendary', snow: 'common', neon: 'rare', tiger: 'epic', moon: 'legendary' } },
      { slot: 'rope', icon: 'link', items: { white: 'common', acid: 'common', ember: 'rare', plasma: 'epic', gold: 'legendary' } },
      { slot: 'claw', icon: 'magnet', items: { anchor: 'common', star: 'rare', hand: 'epic', dragon: 'legendary' } },
      { slot: 'glider', icon: 'airplane', items: { night: 'common', mint: 'common', tiger: 'rare', rose: 'rare', royal: 'legendary', check: 'common', feather: 'rare', flame: 'epic', stars: 'legendary' } },
      { slot: 'sky', icon: 'moon', items: { sunset: 'rare', storm: 'rare', aurora: 'epic', cherry: 'epic' } },
      { slot: 'boom', icon: 'sparkles', items: { ice: 'common', gold: 'rare', neon: 'epic', rainbow: 'legendary' } },
    ],
    set: ['ball_gold', 'glider_royal', 'boom_rainbow'],
    earned: { ball_lava: 'level', ball_planet: 'achievement' },
  },
  starship: {
    slots: [
      { slot: 'light', icon: 'bulb', items: { sunset: 'common', aurora: 'rare', violet: 'epic', gold: 'legendary' } },
      { slot: 'screen', icon: 'flash', items: { amber: 'common', matrix: 'rare', candy: 'epic' } },
      { slot: 'ice', icon: 'snow', items: { emerald: 'rare', rose: 'rare', amber: 'epic', gold: 'legendary' } },
      { slot: 'space', icon: 'planet', items: { ember: 'rare', nebula: 'epic', royal: 'legendary' } },
      { slot: 'pod', icon: 'rocket', items: { navy: 'common', cherry: 'rare', candy: 'epic', gold: 'legendary' } },
      { slot: 'trail', icon: 'flame', items: { ice: 'common', toxic: 'rare', candy: 'epic', gold: 'legendary' } },
      { slot: 'holo', icon: 'body', items: { mint: 'common', rose: 'rare', violet: 'epic', gold: 'legendary' } },
      { slot: 'stamp', icon: 'checkmark-circle', items: { hand: 'common', bolt: 'rare', skull: 'epic', crown: 'legendary' } },
      { slot: 'table', icon: 'aperture', items: { radar: 'common', flower: 'rare', galaxy: 'epic', sun: 'legendary' } },
    ],
    set: ['space_royal', 'ice_gold', 'pod_candy'],
    earned: { ice_emerald: 'level', pod_candy: 'achievement' },
  },
  dodgeball: {
    slots: [
      { slot: 'ball', icon: 'basketball', items: { lemon: 'common', mint: 'rare', berry: 'rare', lava: 'epic', galaxy: 'epic', royal: 'legendary', melon: 'common', bee: 'rare', frost: 'epic', planet: 'legendary' } },
      { slot: 'trail', icon: 'sparkles', items: { ice: 'common', toxic: 'rare', fire: 'epic', violet: 'epic', gold: 'legendary' } },
      { slot: 'burst', icon: 'flash', items: { aqua: 'common', rose: 'rare', lime: 'rare', sun: 'epic' } },
      { slot: 'floor', icon: 'grid', items: { walnut: 'common', ocean: 'rare', candy: 'epic', night: 'legendary' } },
      { slot: 'light', icon: 'bulb', items: { sunset: 'common', aurora: 'rare', midnight: 'epic' } },
      { slot: 'glove', icon: 'hand-left', items: { mint: 'common', rose: 'rare', violet: 'epic', sun: 'legendary' } },
      { slot: 'number', icon: 'shirt', items: { ice: 'common', lime: 'rare', flame: 'epic', gold: 'legendary' } },
    ],
    set: ['trail_gold', 'ball_lava', 'floor_night'],
    earned: { floor_ocean: 'level', ball_lava: 'achievement' },
  },
  hideseek: {
    slots: [
      { slot: 'puff', icon: 'cloud', items: { mint: 'common', candy: 'rare', fire: 'rare', magic: 'epic', gold: 'legendary' } },
      { slot: 'wave', icon: 'flash', items: { ice: 'common', rose: 'common', lime: 'rare', violet: 'rare', ruby: 'epic' } },
      { slot: 'sky', icon: 'sun', items: { morning: 'common', sunset: 'rare', cherry: 'rare', lilac: 'epic', moon: 'legendary' } },
      { slot: 'lamp', icon: 'flashlight', items: { mint: 'common', rose: 'rare', violet: 'epic', gold: 'legendary' } },
      { slot: 'radar', icon: 'radio', items: { aqua: 'common', lime: 'rare', violet: 'epic', gold: 'legendary' } },
      { slot: 'stamp', icon: 'star', items: { star: 'common', heart: 'rare', bolt: 'epic', crown: 'legendary' } },
    ],
    set: ['puff_gold', 'wave_ruby', 'sky_moon'],
    earned: { wave_violet: 'level', puff_magic: 'achievement' },
  },
  dragon: {
    slots: [
      { slot: 'glass', icon: 'cube-outline', items: { rose: 'common', jade: 'common', amethyst: 'rare', ice: 'rare', obsidian: 'epic', sun: 'legendary' } },
      { slot: 'dragon', icon: 'flame', items: { emerald: 'common', sapphire: 'rare', night: 'epic', pearl: 'epic', gold: 'legendary' } },
      { slot: 'lava', icon: 'water', items: { rose: 'rare', venom: 'rare', frost: 'epic', plasma: 'legendary' } },
      { slot: 'egg', icon: 'trophy', items: { silver: 'common', ruby: 'rare', turquoise: 'rare', galaxy: 'epic' } },
      { slot: 'kraken', icon: 'boat', items: { moss: 'common', abyss: 'rare', ghost: 'epic', ember: 'legendary' } },
      { slot: 'owl', icon: 'cog', items: { copper: 'common', silver: 'rare', verdigris: 'epic', obsidian: 'legendary' } },
      { slot: 'snake', icon: 'leaf', items: { lapis: 'common', sunstone: 'rare', marble: 'epic', garnet: 'legendary' } },
    ],
    set: ['dragon_gold', 'glass_sun', 'egg_ruby'],
    earned: { glass_jade: 'level', egg_ruby: 'achievement' },
  },
  estate: {
    slots: [
      { slot: 'pawn', icon: 'car', items: { teapot: 'common', nazar: 'rare', cat: 'rare', balloon: 'epic', tram: 'epic', crown: 'legendary' } },
      { slot: 'board', icon: 'grid', items: { rose: 'common', marble: 'rare', carpet: 'epic', neon: 'legendary' } },
      { slot: 'sea', icon: 'water', items: { lavender: 'common', moon: 'rare', sunset: 'rare', gold: 'epic' } },
      { slot: 'dice', icon: 'dice', items: { ruby: 'common', midnight: 'rare', gold: 'epic' } },
      { slot: 'table', icon: 'cube-outline', items: { ebony: 'common', midnight: 'common', emerald: 'rare' } },
      { slot: 'trail', icon: 'sparkles', items: { stars: 'common', petals: 'rare', coins: 'legendary' } },
    ],
    set: ['board_neon', 'pawn_crown', 'trail_coins'],
    earned: { sea_moon: 'level', pawn_balloon: 'achievement' },
  },
  checkers: {
    slots: [
      { slot: 'board', icon: 'grid', items: { tulip: 'rare', bosphorus: 'rare', emerald: 'epic', onyx: 'epic', sultan: 'legendary' } },
      { slot: 'pieces', icon: 'ellipse', items: { amber: 'common', jade: 'rare', copper: 'rare', sapphire: 'epic', ruby: 'epic', gold: 'legendary' } },
      { slot: 'room', icon: 'image', items: { umbrellas: 'common', lounge: 'rare', concert: 'epic' } },
      { slot: 'table', icon: 'cube-outline', items: { ebony: 'common', leather: 'rare', nero: 'epic' } },
    ],
    set: ['board_sultan', 'pieces_gold', 'room_concert'],
    earned: { pieces_copper: 'level', board_onyx: 'achievement' },
  },
  fourup: {
    slots: [
      { slot: 'frame', icon: 'grid', items: { candy: 'common', chrome: 'rare', neon: 'epic', glass: 'epic', gold: 'legendary' } },
      { slot: 'discs', icon: 'disc', items: { amber: 'common', opal: 'rare', gems: 'epic', plasma: 'epic', royal: 'legendary' } },
      { slot: 'room', icon: 'image', items: { garden: 'common', market: 'rare', concert: 'epic' } },
      { slot: 'table', icon: 'cube-outline', items: { ebony: 'common', leather: 'rare', nero: 'rare' } },
    ],
    set: ['frame_gold', 'discs_royal', 'room_concert'],
    earned: { discs_opal: 'level', frame_neon: 'achievement' },
  },
  mangala: {
    slots: [
      { slot: 'board', icon: 'grid', items: { ebony: 'common', copper: 'rare', emerald: 'rare', night: 'epic', iznik: 'legendary' } },
      { slot: 'stones', icon: 'sparkles', items: { ice: 'common', pearls: 'rare', galaxy: 'epic', rubies: 'epic', jewels: 'epic', gold: 'legendary' } },
      { slot: 'room', icon: 'image', items: { tavern: 'common', harbour: 'rare', ballroom: 'epic' } },
      { slot: 'table', icon: 'cube-outline', items: { leather: 'common', marble: 'rare', emerald: 'rare' } },
    ],
    set: ['board_iznik', 'stones_gold', 'room_ballroom'],
    earned: { stones_pearls: 'level', board_night: 'achievement' },
  },
  domino: {
    slots: [
      { slot: 'tiles', icon: 'keypad', items: { tulip: 'common', candy: 'rare', marble: 'rare', jade: 'epic', neon: 'epic', gold: 'legendary' } },
      { slot: 'room', icon: 'image', items: { market: 'common', lounge: 'rare', harbour: 'rare', arena: 'epic' } },
      { slot: 'table', icon: 'cube-outline', items: { ebony: 'common', leather: 'rare', midnight: 'rare', nero: 'legendary' } },
    ],
    set: ['tiles_gold', 'table_nero', 'room_arena'],
    earned: { tiles_marble: 'level', tiles_jade: 'achievement' },
  },
  king: {
    slots: [
      { slot: 'face', icon: 'document', items: { rose: 'rare', mint: 'rare', sepia: 'epic', velvet: 'legendary' } },
      { slot: 'back', icon: 'albums', items: { laurel: 'rare', lattice: 'rare', crown: 'epic', peacock: 'epic', gold: 'legendary' } },
      { slot: 'room', icon: 'image', items: { garden: 'common', fireside: 'rare', tavern: 'rare', arena: 'epic' } },
      { slot: 'table', icon: 'cube-outline', items: { ebony: 'common', emerald: 'rare', marble: 'epic', nero: 'legendary' } },
    ],
    set: ['face_velvet', 'back_gold', 'table_nero'],
    earned: { back_laurel: 'level', table_marble: 'achievement' },
  },
  rummy51: {
    slots: [
      { slot: 'face', icon: 'document', items: { rose: 'rare', mint: 'rare', sepia: 'epic', velvet: 'legendary' } },
      { slot: 'back', icon: 'albums', items: { tulip: 'rare', anchor: 'rare', deco: 'epic', lattice: 'epic', gold: 'legendary' } },
      { slot: 'room', icon: 'image', items: { harbour: 'common', garden: 'rare', ballroom: 'rare', concert: 'epic' } },
      { slot: 'table', icon: 'cube-outline', items: { leather: 'common', midnight: 'rare', marble: 'epic', nero: 'legendary' } },
    ],
    set: ['face_velvet', 'back_gold', 'table_nero'],
    earned: { back_anchor: 'level', table_marble: 'achievement' },
  },
  bluff: {
    slots: [
      { slot: 'face', icon: 'document', items: { rose: 'rare', mint: 'rare', sepia: 'epic', velvet: 'legendary' } },
      { slot: 'back', icon: 'albums', items: { flame: 'rare', spades: 'rare', peacock: 'epic', crown: 'epic', gold: 'legendary' } },
      { slot: 'room', icon: 'image', items: { market: 'common', lounge: 'rare', harbour: 'rare', concert: 'epic' } },
      { slot: 'table', icon: 'cube-outline', items: { ebony: 'common', midnight: 'rare', leather: 'epic', nero: 'legendary' } },
    ],
    set: ['face_velvet', 'back_gold', 'table_nero'],
    earned: { back_spades: 'level', table_leather: 'achievement' },
  },
  pisti: {
    slots: [
      { slot: 'back', icon: 'albums', items: { tulip: 'rare', anchor: 'rare', peacock: 'epic', flame: 'epic', crown: 'legendary' } },
      { slot: 'face', icon: 'document', items: { rose: 'rare', mint: 'rare', sepia: 'epic', velvet: 'legendary' } },
      { slot: 'scene', icon: 'boat', items: { candy: 'rare', aurora: 'epic', ember: 'epic', royal: 'legendary' } },
    ],
    set: ['back_crown', 'face_velvet', 'scene_royal'],
    earned: { back_anchor: 'level', scene_aurora: 'achievement' },
  },
  batak: {
    slots: [
      { slot: 'back', icon: 'albums', items: { lattice: 'rare', laurel: 'rare', spades: 'epic', deco: 'epic', gold: 'legendary' } },
      { slot: 'face', icon: 'document', items: { rose: 'rare', mint: 'rare', sepia: 'epic', velvet: 'legendary' } },
      { slot: 'felt', icon: 'grid', items: { teal: 'common', rose: 'common', violet: 'rare', onyx: 'epic', gold: 'legendary' } },
    ],
    set: ['back_gold', 'face_velvet', 'felt_gold'],
    earned: { back_laurel: 'level', felt_onyx: 'achievement' },
  },
  trivia: {
    slots: [
      { slot: 'lights', icon: 'sun', items: { ice: 'common', candy: 'rare', emerald: 'rare', ruby: 'epic', rainbow: 'legendary' } },
      { slot: 'frame', icon: 'image', items: { navy: 'common', rosewood: 'rare', velvet: 'rare', neon: 'epic', royal: 'legendary' } },
      { slot: 'desk', icon: 'cube-outline', items: { marble: 'common', ruby: 'rare', ocean: 'rare', galaxy: 'epic', gold: 'legendary' } },
    ],
    set: ['lights_rainbow', 'frame_royal', 'desk_gold'],
    earned: { lights_candy: 'level', frame_neon: 'achievement' },
  },
  memory: {
    slots: [
      { slot: 'back', icon: 'grid', items: { terracotta: 'common', rose: 'rare', emerald: 'rare', night: 'epic', gold: 'legendary' } },
      { slot: 'wall', icon: 'home', items: { sand: 'common', brick: 'common', garden: 'rare', marble: 'epic', palace: 'legendary' } },
    ],
    set: ['back_gold', 'wall_palace', 'victory_tiles'],
    earned: { back_rose: 'level', wall_marble: 'achievement' },
  },
  word_chain: {
    slots: [
      { slot: 'board', icon: 'grid', items: { black: 'common', navy: 'rare', plum: 'rare', wine: 'epic', space: 'legendary' } },
      { slot: 'chalk', icon: 'pencil', items: { mint: 'common', coral: 'common', sky: 'rare', neon: 'epic', gold: 'legendary' } },
      { slot: 'wood', icon: 'cube-outline', items: { cherry: 'common', navy: 'rare', forest: 'rare', ebony: 'epic', gold: 'legendary' } },
    ],
    set: ['board_space', 'chalk_gold', 'wood_gold'],
    earned: { board_navy: 'level', chalk_neon: 'achievement' },
  },
  subway: {
    slots: [
      { slot: 'suit', icon: 'shirt', items: { mint: 'rare', cherry: 'rare', cobalt: 'rare', violet: 'epic', shadow: 'epic', gold: 'legendary' } },
      { slot: 'jet', icon: 'flash', items: { lime: 'common', magenta: 'rare', solar: 'rare', crimson: 'epic', royal: 'legendary' } },
    ],
    set: ['suit_gold', 'jet_royal', 'victory_trails'],
    earned: { suit_mint: 'level', suit_shadow: 'achievement' },
  },
  racing: {
    slots: [
      { slot: 'wheels', icon: 'disc', items: { red: 'rare', bronze: 'rare', neon: 'legendary' } },
      { slot: 'livery', icon: 'palette', items: { checker: 'rare', camo: 'epic', galaxy: 'legendary' } },
      { slot: 'neon', icon: 'flash', items: { green: 'epic', violet: 'epic', gold: 'legendary' } },
    ],
    set: ['wheels_neon', 'livery_galaxy', 'neon_gold'],
    earned: {},
  },
  okey: {
    slots: [
      // `cloth` is a whole table theme (games/okey/themes.ts); the purple one of Catpa is everybody's
      { slot: 'cloth', icon: 'palette', items: { green: 'common', turquoise: 'rare', burgundy: 'rare', violet: 'rare', midnight: 'epic', emerald: 'epic', black: 'epic', gold: 'legendary' } },
      { slot: 'rack', icon: 'cube-outline', items: { cherry: 'common', ebony: 'rare', turquoise: 'rare', violet: 'epic', gold: 'legendary' } },
      { slot: 'tile', icon: 'grid', items: { snow: 'rare', mint: 'rare', rose: 'rare', night: 'epic', gold: 'legendary' } },
    ],
    set: ['tile_gold', 'rack_gold', 'cloth_black'],
    earned: { cloth_gold: 'set' },
  },
};
