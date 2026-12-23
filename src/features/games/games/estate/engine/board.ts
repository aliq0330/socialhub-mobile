/**
 * The board of "Şehrin Sahibi": one trip around Turkey, 32 fields. Cities belong to the seven regions, four sights stand alone. Prices are in
 * game money (₺). Pure data; the names are translated (`arcade.estate.tile.*`).
 */
export const REGIONS = ['southeast', 'east', 'blacksea', 'central', 'south', 'aegean', 'marmara'] as const;
export type Region = (typeof REGIONS)[number];

export type Tile =
  | { kind: 'start' | 'storm' | 'festival' | 'airport' | 'surprise' | 'tax'; id: string }
  | { kind: 'city'; id: string; region: Region; price: number }
  | { kind: 'sight'; id: string; price: number };

const city = (id: string, region: Region, price: number): Tile => ({ kind: 'city', id, region, price });
const sight = (id: string): Tile => ({ kind: 'sight', id, price: 160 });

export const TILES: readonly Tile[] = [
  { kind: 'start', id: 'start' },
  city('mardin', 'southeast', 80), city('urfa', 'southeast', 90), sight('nemrut'), city('antep', 'southeast', 110), { kind: 'surprise', id: 'surprise' }, city('kars', 'east', 120), city('van', 'east', 130),
  { kind: 'storm', id: 'storm' },
  city('erzurum', 'east', 140), city('rize', 'blacksea', 150), city('trabzon', 'blacksea', 170), sight('kapadokya'), city('samsun', 'blacksea', 180), { kind: 'surprise', id: 'surprise' }, city('konya', 'central', 190),
  { kind: 'festival', id: 'festival' },
  city('kayseri', 'central', 200), city('ankara', 'central', 230), sight('pamukkale'), city('mersin', 'south', 220), city('adana', 'south', 240), { kind: 'surprise', id: 'surprise' }, city('antalya', 'south', 270),
  { kind: 'airport', id: 'airport' },
  city('denizli', 'aegean', 260), city('mugla', 'aegean', 290), sight('efes'), city('izmir', 'aegean', 320), { kind: 'tax', id: 'tax' }, city('bursa', 'marmara', 340), city('istanbul', 'marmara', 400),
];
export const FIELDS = TILES.length;
export const [START, STORM, FESTIVAL, AIRPORT] = [0, 8, 16, 24] as const;
export const SIGHTS: readonly number[] = TILES.flatMap((t, i) => (t.kind === 'sight' ? [i] : []));
export const CITIES: readonly number[] = TILES.flatMap((t, i) => (t.kind === 'city' ? [i] : []));
export const regionTiles = (r: Region): number[] => CITIES.filter((i) => (TILES[i] as { region: Region }).region === r);
export const priceOf = (i: number): number => { const t = TILES[i]!; return t.kind === 'city' || t.kind === 'sight' ? t.price : 0; };
export const regionOf = (i: number): Region | null => { const t = TILES[i]!; return t.kind === 'city' ? t.region : null; };

/** Land, house, apartment block, tower, landmark. */
export const TOP_LEVEL = 4;
/** What the next step costs, as a share of the price of the land. */
const BUILD = [0, 0.5, 0.6, 0.8, 1.1] as const;
/** Rent as a share of the price of the land. */
const RENT = [0.25, 0.8, 1.6, 2.8, 4.8] as const;
const ten = (v: number): number => Math.round(v / 10) * 10;
export const buildCost = (i: number, level: number): number => ten(priceOf(i) * BUILD[level]!);
/** Land with everything on it, at the price it was built for. */
export const worthOf = (i: number, level: number): number => { let sum = priceOf(i); for (let l = 1; l <= level; l += 1) sum += buildCost(i, l); return sum; };
/** Rent before regions, festivals and the number of sights. */
export const baseRent = (i: number, level: number): number => ten(priceOf(i) * RENT[level]!);
export const sightRent = (owned: number): number => [0, 60, 140, 300, 600][owned] ?? 600;

/** Surprise cards; what each one does is in `engine.ts`. */
export const CARDS = ['prize', 'refund', 'birthday', 'fine', 'repairs', 'toStart', 'back', 'toStorm', 'toAirport', 'guest', 'coupon', 'gift', 'toFestival', 'interest'] as const;
export type Card = (typeof CARDS)[number];
