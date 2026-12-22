/**
 * The pictures of the memory game: fifteen painted tile motifs and the pattern of a tile's back, as plain SVG path data on a 48 x 48
 * grid (own drawings, no picture files). The server sends a number per face-up card (0-14); `motifOf` picks the motif. The motifs differ
 * in shape as well as in colour, so a pair can be told without seeing colours.
 */
export const GLAZE = {
  cobalt: '#1D4E9E',
  night: '#12284C',
  turquoise: '#1C9CA0',
  coral: '#D9432F',
  leaf: '#3E8E57',
  ochre: '#E3A72F',
  white: '#FFFFFF',
} as const;
export type Glaze = keyof typeof GLAZE;

export interface Paint {
  d: string;
  c: Glaze;
  /** Line width; without it the shape is filled. */
  w?: number;
}
export interface Motif {
  id: string;
  parts: readonly Paint[];
}

const disc = (x: number, y: number, r: number): string => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

function star(points: number, outer: number, inner: number, turn = 0): string {
  const p: string[] = [];
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const a = turn + (Math.PI * i) / points - Math.PI / 2;
    p.push(`${(24 + r * Math.cos(a)).toFixed(2)} ${(24 + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${p.join('L')}Z`;
}

export const MOTIFS: readonly Motif[] = [
  { id: 'tulip', parts: [
    { d: 'M24 27V43', c: 'leaf', w: 2.6 },
    { d: 'M24 42C15 40 11 33 11 26C18 28 23 34 24 42ZM24 42C33 40 37 33 37 26C30 28 25 34 24 42Z', c: 'leaf' },
    { d: 'M14 9C13 19 15 28 24 29C33 28 35 19 34 9C30 11 28 14 27 17L24 5L21 17C20 14 18 11 14 9Z', c: 'coral' },
    { d: 'M24 13C22 18 22 22 24 26C26 22 26 18 24 13Z', c: 'white' },
  ] },
  { id: 'eye', parts: [{ d: disc(24, 24, 18), c: 'cobalt' }, { d: disc(24, 24, 11.5), c: 'white' }, { d: disc(24, 24, 7.5), c: 'turquoise' }, { d: disc(24, 24, 3.8), c: 'night' }] },
  { id: 'fish', parts: [
    { d: 'M5 24C11 13 25 12 33 24C25 36 11 35 5 24Z', c: 'turquoise' },
    { d: 'M31 24L43 14C41 21 41 27 43 34Z', c: 'cobalt' },
    { d: 'M20 17C23 21 23 27 20 31M26 19C28 22 28 26 26 29', c: 'white', w: 1.8 },
    { d: disc(12.5, 22, 1.9), c: 'night' },
  ] },
  { id: 'bird', parts: [
    { d: 'M7 17L15 13C19 10 25 13 26 19L41 33C33 38 18 38 14 28C13 24 13 21 13 19Z', c: 'cobalt' },
    { d: 'M20 23C27 22 32 26 34 32C27 33 21 30 20 23Z', c: 'turquoise' },
    { d: 'M21 36V43M26 36V43', c: 'coral', w: 2.2 },
    { d: disc(18, 17, 1.7), c: 'white' },
  ] },
  { id: 'boat', parts: [
    { d: 'M6 32H42C40 38 36 41 31 41H17C12 41 8 38 6 32Z', c: 'coral' },
    { d: 'M23 6V29H9C12 20 17 12 23 6Z', c: 'cobalt' },
    { d: 'M26 11C33 16 37 22 38 29H26Z', c: 'turquoise' },
  ] },
  { id: 'crescent', parts: [
    { d: 'M30 7A18 18 0 1 0 41 32A15 15 0 0 1 30 7Z', c: 'ochre' },
    { d: 'M34 15L36 20L41 20L37 23.4L38.6 28.4L34 25.4L29.4 28.4L31 23.4L27 20L32 20Z', c: 'cobalt' },
  ] },
  { id: 'sun', parts: [{ d: star(12, 20, 13), c: 'ochre' }, { d: disc(24, 24, 9.5), c: 'coral' }, { d: disc(24, 24, 5), c: 'white' }] },
  { id: 'pomegranate', parts: [
    { d: 'M18 5L22 9L24 4L26 9L30 5L29 14H19Z', c: 'leaf' },
    { d: disc(24, 27, 15), c: 'coral' },
    { d: 'M24 17C31 20 32 32 24 38C16 32 17 20 24 17Z', c: 'white' },
    { d: `${disc(24, 23, 2.3)}${disc(21, 28, 2.3)}${disc(27, 28, 2.3)}${disc(24, 33, 2.3)}`, c: 'coral' },
  ] },
  { id: 'cypress', parts: [
    { d: 'M24 3C33 14 34 28 30 37H18C14 28 15 14 24 3Z', c: 'leaf' },
    { d: 'M24 12V36M24 22L19 17M24 28L30 22M24 33L18.5 27.5', c: 'white', w: 1.7 },
    { d: 'M22 37H26V44H22Z', c: 'night' },
  ] },
  { id: 'tea', parts: [
    { d: 'M15 8H33C31 15 29 19 31 24C33 30 31 36 28 37H20C17 36 15 30 17 24C19 19 17 15 15 8Z', c: 'coral' },
    { d: 'M15 8H33L32 12H16Z', c: 'white' },
    { d: 'M15 8H33L32 12H16Z', c: 'night', w: 1.4 },
    { d: 'M9 39H39C37 43 33 44 29 44H19C15 44 11 43 9 39Z', c: 'cobalt' },
  ] },
  { id: 'saz', parts: [
    { d: 'M8 42C6 22 18 8 41 6C40 28 28 42 8 42Z', c: 'turquoise' },
    { d: 'M9 41C18 32 26 22 35 12M19 31C19 26 19 23 17 20M26 23C26 19 26 17 25 14M20 30C25 31 29 31 32 29', c: 'white', w: 1.8 },
  ] },
  { id: 'rosette', parts: [{ d: star(8, 20, 14.5), c: 'cobalt' }, { d: star(8, 12, 6), c: 'white' }, { d: disc(24, 24, 3.4), c: 'coral' }] },
  { id: 'key', parts: [
    { d: disc(16, 15, 8), c: 'ochre', w: 4.4 },
    { d: 'M21.5 21L39 39M31 31L36 26M36 36L41 31', c: 'ochre', w: 4.4 },
  ] },
  { id: 'cherries', parts: [
    { d: 'M15 29C17 19 23 12 33 7M33 29C34 20 34 13 33 7', c: 'leaf', w: 2.4 },
    { d: 'M33 7C28 4 21 5 17 10C24 13 30 12 33 7Z', c: 'leaf' },
    { d: `${disc(14, 34, 8)}${disc(33, 35, 8)}`, c: 'coral' },
    { d: `${disc(11.5, 31.5, 2)}${disc(30.5, 32.5, 2)}`, c: 'white' },
  ] },
  { id: 'butterfly', parts: [
    { d: 'M23 23C18 9 6 8 5 15C4 22 13 27 23 25ZM25 23C30 9 42 8 43 15C44 22 35 27 25 25Z', c: 'cobalt' },
    { d: 'M23 26C14 26 9 31 11 37C14 42 22 37 23 28ZM25 26C34 26 39 31 37 37C34 42 26 37 25 28Z', c: 'ochre' },
    { d: `${disc(13, 17, 2.8)}${disc(35, 17, 2.8)}`, c: 'white' },
    { d: 'M24 16V38M24 17L19 9M24 17L29 9', c: 'night', w: 2.2 },
  ] },
];

/** The motif of a card number from the server; a number beyond the list wraps instead of drawing nothing. */
export const motifOf = (symbol: number): Motif => MOTIFS[((symbol % MOTIFS.length) + MOTIFS.length) % MOTIFS.length]!;

/** The back: a rosette in the middle and quarter rings in the corners, so neighbouring closed tiles join into one wall pattern. */
export const TILE_BACK: readonly Paint[] = [
  { d: 'M0 0H48V48H0Z', c: 'cobalt' },
  { d: 'M0 0H15A15 15 0 0 1 0 15ZM48 0V15A15 15 0 0 1 33 0ZM48 48H33A15 15 0 0 1 48 33ZM0 48V33A15 15 0 0 1 15 48Z', c: 'turquoise' },
  { d: 'M15 0A15 15 0 0 1 0 15M48 15A15 15 0 0 1 33 0M33 48A15 15 0 0 1 48 33M0 33A15 15 0 0 1 15 48', c: 'white', w: 1.8 },
  { d: 'M0 0H6A6 6 0 0 1 0 6ZM48 0V6A6 6 0 0 1 42 0ZM48 48H42A6 6 0 0 1 48 42ZM0 48V42A6 6 0 0 1 6 48Z', c: 'coral' },
  { d: star(8, 15.5, 9.5), c: 'white' },
  { d: star(8, 11.5, 7), c: 'cobalt' },
  { d: disc(24, 24, 4), c: 'coral' },
];
