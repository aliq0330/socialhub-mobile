/**
 * The icons of the buttons over a 3D room, drawn for this app on a 24 x 24 field: white lines with one lime detail each (RULES.md C.9). Data only.
 * `w` is the width of the line, `lime` the detail, `dot` a filled circle (x, y, radius).
 */
export interface PadStroke { d?: string; dot?: readonly [number, number, number]; w?: number; lime?: true }

const line = (d: string, w = 2.4): PadStroke => ({ d, w });
const lime = (d: string, w = 2.4): PadStroke => ({ d, w, lime: true });

export const PAD_ICONS = {
  door: [line('M13.5 7.2V6a2.5 2.5 0 0 0-2.5-2.5H6.5A2.5 2.5 0 0 0 4 6v12a2.5 2.5 0 0 0 2.5 2.5H11a2.5 2.5 0 0 0 2.5-2.5v-1.2'), lime('M9.5 12H20.5M17 8.5l3.5 3.5-3.5 3.5')],
  crowd: [line('M5.7 8a3.4 3.4 0 1 0 6.8 0a3.4 3.4 0 1 0-6.8 0M2.8 19.5c.3-3.5 2.7-5.3 6.3-5.3s6 1.8 6.3 5.3'), lime('M16 4.9a3.3 3.3 0 0 1 0 6.2M18.3 14.8c1.7.8 2.7 2.4 2.9 4.7')],
  menu: [line('M4 6.5h16M4 17.5h16', 2.6), lime('M4 12h9.5', 2.6)],
  face: [line('M12 3.3c6.3 0 8.7 2.4 8.7 8.7s-2.4 8.7-8.7 8.7-8.7-2.4-8.7-8.7S5.7 3.3 12 3.3z'), line('M9 9.4v.8M15 9.4v.8', 2.7), lime('M8.3 14.2c.9 1.5 2.1 2.2 3.7 2.2s2.8-.7 3.7-2.2')],
  moves: [line('M10.2 4.5a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0-4.6 0M5.3 7.7l3.4 2.6h5.6l4-3.3M11.5 10.5v4.2M11.5 14.7l3.6 2.2-.5 4.6M11.5 14.7l-2.3 3.5-3.7 1.3', 2.3), lime('M19.2 11.5c.8 1.2 1 2.5.6 3.9', 2.3)],
  speech: [line('M12 4c5.3 0 8.8 2.9 8.8 7.3s-3.5 7.3-8.8 7.3c-.9 0-1.7-.1-2.5-.2L5.5 20.8l.4-4C4.1 15.5 3.2 13.6 3.2 11.3 3.2 6.9 6.7 4 12 4z'), lime('M8.5 11.4h7')],
  plane: [line('M4.5 11 19.7 4.3 13 19.5l-2.5-6z', 2.3)],
  sit: [{ dot: [12.7, 3.9, 2.7] }, line('M11.9 9.6v5.3h5v5.4', 3.3), lime('M6.3 9v12M6.3 18h6', 2.1)],
  rise: [{ dot: [9, 3.9, 2.7] }, line('M9 9.6v5M9 14.8l2.4 6M9 14.8l-2.4 6', 3.2), lime('M17.7 15V7M14.7 9.8l3-3 3 3')],
  tiles: [line('M5 5.5h5.5a1.8 1.8 0 0 1 1.8 1.8v9.4a1.8 1.8 0 0 1-1.8 1.8H5a1.8 1.8 0 0 1-1.8-1.8V7.3A1.8 1.8 0 0 1 5 5.5z', 2.2), { dot: [7.7, 12, 1.7], lime: true }, line('M15.5 6l3.7.8a1.8 1.8 0 0 1 1.4 2.1l-1.7 8a1.8 1.8 0 0 1-2.1 1.4l-1-.2', 2.2)],
  cup: [line('M5 9.5h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10.8h1.3a2.4 2.4 0 0 1 0 4.8h-1.6', 2.3), lime('M8.5 3.5v2.5M12.5 3.5v2.5', 2.3)],
  turn: [line('M9.5 19H6.5A2 2 0 0 1 4.5 17V5.5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2V9M9.5 13h9a2 2 0 0 1 2 2v3.5a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2z', 2.2), lime('M17 4.5a4.5 4.5 0 0 1 3.5 4', 2.2)],
  aim: [line('M4.5 12a7.5 7.5 0 1 0 15 0a7.5 7.5 0 1 0-15 0M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22', 2.2), { dot: [12, 12, 2.3], lime: true }],
} as const satisfies Record<string, readonly PadStroke[]>;

export type PadGlyph = keyof typeof PAD_ICONS;

/** Names of the app's own icons that have a drawing of their own here, so whoever hands over a menu or a step needs to know only those. */
export const PAD_ALIAS: Readonly<Record<string, PadGlyph>> = { chair: 'sit', walk: 'rise', cafe: 'cup', people: 'crowd', target: 'aim', 'turn-portrait': 'turn', 'turn-landscape': 'turn' };

export const padGlyph = (name: string): PadGlyph | null => (Object.hasOwn(PAD_ICONS, name) ? (name as PadGlyph) : (PAD_ALIAS[name] ?? null));
