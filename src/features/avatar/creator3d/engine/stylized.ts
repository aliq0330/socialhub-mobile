/**
 * The stylized avatars: the app's own man and woman. One fixed body per sex (height, weight and head never change); what a
 * person picks is a small `StylizedLook` (skin tone, eyes, brows, face controls, hair, clothes, jewellery, accessories and
 * their colours). Men and women have their own hair styles, clothes and accessories (the catalogue of each body).
 *
 * Pure TypeScript (no Three.js, no React Native): runs under `node --test`.
 */
import { isDanceId, type DanceId } from './dances.ts';
import { STYLIZED_DATA } from './stylizedData.ts';
import { FACE_CONTROLS, STYLIZED_SLOTS, type FaceControl, type StylizedItemData, type StylizedLook, type StylizedSexData, type StylizedSlot } from './stylizedTypes.ts';
import type { Sex } from './types.ts';

export * from './stylizedTypes.ts';

export function stylizedData(sex: Sex): StylizedSexData {
  return STYLIZED_DATA[sex];
}

/** Fixed standing height of each body, in centimetres (the world and the profile use it). */
export function stylizedHeightCm(sex: Sex): number {
  return Math.round(STYLIZED_DATA[sex].body.height * 1000) / 10;
}

// ---- colours ------------------------------------------------------------------------------------------------------------------

/** Palette of item and hair colours (ids are stored; labels are translated by id: `avatarCreator.stylized.color.<id>`). */
export const STYLIZED_PALETTE: Readonly<Record<string, string>> = {
  white: '#F2F2F0',
  black: '#2A2A2E',
  gray: '#8B8F9C',
  dgray: '#4B4B55',
  navy: '#2F3F7A',
  blue: '#3A6FC4',
  red: '#C8453F',
  green: '#3F9A6B',
  yellow: '#E6B93A',
  purple: '#7B5BC4',
  khaki: '#A39468',
  beige: '#CDB994',
  pink: '#E07AA6',
  olive: '#6B6B3A',
  thread: '#D8CFB8',
  gunmetal: '#5A5D66',
  gold: '#C9A227',
  silver: '#C8CCD6',
  brown: '#6B3F2A',
  sole: '#F4F2EC',
  denim: '#4A6FA5',
  lens: '#1C2230',
  hair_brown: '#6B3F2A',
  hair_black: '#1F1B1A',
  hair_blonde: '#D9AD4F',
  hair_ginger: '#B4532A',
  hair_gray: '#A3A3AE',
  hair_purple: '#7B5BC4',
  hair_pink: '#E07AA6',
};

export interface StylizedSwatch {
  id: string;
  hex: string;
}

/** Skin tones (the order of the Ten panel). */
export const STYLIZED_SKINS: readonly StylizedSwatch[] = [
  { id: 'fair', hex: '#F7DCC8' },
  { id: 'wheat', hex: '#EFC7A2' },
  { id: 'bronze', hex: '#D9A679' },
  { id: 'tan', hex: '#B27A52' },
  { id: 'deep', hex: '#7A4B32' },
];

/** Eye colours. */
export const STYLIZED_EYES: readonly StylizedSwatch[] = [
  { id: 'blue', hex: '#2F9BC0' },
  { id: 'green', hex: '#3F8F5E' },
  { id: 'brown', hex: '#7B4A2A' },
  { id: 'navy', hex: '#4B5AA8' },
  { id: 'gray', hex: '#7D8794' },
];

export const STYLIZED_HAIR_COLORS: readonly string[] = ['hair_brown', 'hair_black', 'hair_blonde', 'hair_ginger', 'hair_gray', 'hair_purple', 'hair_pink'];

/** Brows of a bald head (no hair colour to follow). */
const BALD_BROW_HEX = '#3A2A20';

export function paletteHex(id: string, fallback = '#FFFFFF'): string {
  return STYLIZED_PALETTE[id] ?? fallback;
}

const hexToRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbToHex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`.toUpperCase();

/** Brows follow the hair, a little darker (a bald head gets dark brown brows). */
export function browHex(look: StylizedLook): string {
  if (!look.worn.hair) return BALD_BROW_HEX;
  const [r, g, b] = hexToRgb(paletteHex(look.hairColor, BALD_BROW_HEX));
  const [dr, dg, db] = hexToRgb(BALD_BROW_HEX);
  const k = 0.45;
  return rgbToHex(r + (dr - r) * k, g + (dg - g) * k, b + (db - b) * k);
}

export function skinHex(look: StylizedLook): string {
  return STYLIZED_SKINS.find((s) => s.id === look.skin)?.hex ?? STYLIZED_SKINS[1]!.hex;
}

export function eyeHex(look: StylizedLook): string {
  return STYLIZED_EYES.find((s) => s.id === look.eyes)?.hex ?? STYLIZED_EYES[2]!.hex;
}

// ---- catalogue ----------------------------------------------------------------------------------------------------------------

export function stylizedItem(sex: Sex, id: string): StylizedItemData | undefined {
  return STYLIZED_DATA[sex].items.find((i) => i.id === id);
}

export function stylizedItemsFor(sex: Sex, slot: StylizedSlot): readonly StylizedItemData[] {
  return STYLIZED_DATA[sex].items.filter((i) => i.slot === slot);
}

/** Slots that are always worn (there is no bare option). */
export const REQUIRED_SLOTS: ReadonlySet<StylizedSlot> = new Set(['top', 'bottom']);

/** The colour an item is shown in (its own pick, else its default). */
export function itemColor(look: StylizedLook, item: StylizedItemData): string {
  const c = look.colors[item.id];
  return c && item.colors.includes(c) ? c : item.default;
}

// ---- defaults -----------------------------------------------------------------------------------------------------------------

const DEFAULT_FACE: Readonly<Record<Sex, Record<FaceControl, number>>> = {
  male: { eyeSize: 50, eyeGap: 50, eyeTilt: 50, noseSize: 50, mouthWidth: 50, jawWidth: 55 },
  female: { eyeSize: 58, eyeGap: 50, eyeTilt: 58, noseSize: 38, mouthWidth: 46, jawWidth: 34 },
};

const DEFAULT_WORN: Readonly<Record<Sex, Partial<Record<StylizedSlot, string>>>> = {
  male: { hair: 'hair_short', top: 'tee', bottom: 'cargo_pants', shoes: 'sneakers' },
  female: { hair: 'hair_long', top: 'tee', bottom: 'skirt', shoes: 'sneakers' },
};

export function defaultFace(sex: Sex): Record<FaceControl, number> {
  return { ...DEFAULT_FACE[sex] };
}

export function defaultStylizedLook(sex: Sex): StylizedLook {
  return {
    v: 1,
    skin: 'wheat',
    eyes: 'brown',
    brow: 'normal',
    hairColor: sex === 'male' ? 'hair_brown' : 'hair_blonde',
    face: defaultFace(sex),
    worn: { ...DEFAULT_WORN[sex] },
    colors: {},
  };
}

// ---- reading stored looks -----------------------------------------------------------------------------------------------------

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Tolerant reader: anything stored becomes a valid look for this sex (unknown ids fall back, values are clamped). */
export function normalizeStylizedLook(input: unknown, sex: Sex): StylizedLook {
  const raw = isRecord(input) ? input : {};
  const base = defaultStylizedLook(sex);
  const data = STYLIZED_DATA[sex];
  const face = defaultFace(sex);
  if (isRecord(raw.face)) {
    for (const k of FACE_CONTROLS) {
      const v = raw.face[k];
      if (typeof v === 'number' && Number.isFinite(v)) face[k] = Math.round(Math.min(100, Math.max(0, v)));
    }
  }
  const worn: Partial<Record<StylizedSlot, string>> = {};
  const rawWorn = isRecord(raw.worn) ? raw.worn : null;
  for (const slot of STYLIZED_SLOTS) {
    const v = rawWorn ? rawWorn[slot] : base.worn[slot];
    const item = typeof v === 'string' ? data.items.find((i) => i.id === v && i.slot === slot) : undefined;
    if (item) worn[slot] = item.id;
    else if (REQUIRED_SLOTS.has(slot)) worn[slot] = base.worn[slot] ?? stylizedItemsFor(sex, slot)[0]?.id;
  }
  const colors: Record<string, string> = {};
  if (isRecord(raw.colors)) {
    for (const [k, v] of Object.entries(raw.colors)) {
      const item = data.items.find((i) => i.id === k);
      if (item && typeof v === 'string' && item.colors.includes(v)) colors[k] = v;
    }
  }
  const pick = (v: unknown, allowed: readonly string[], fallback: string) => (typeof v === 'string' && allowed.includes(v) ? v : fallback);
  const look: StylizedLook = {
    v: 1,
    skin: pick(raw.skin, STYLIZED_SKINS.map((s) => s.id), base.skin),
    eyes: pick(raw.eyes, STYLIZED_EYES.map((s) => s.id), base.eyes),
    brow: pick(raw.brow, data.body.browShapes, base.brow),
    hairColor: pick(raw.hairColor, STYLIZED_HAIR_COLORS, base.hairColor),
    face,
    worn,
    colors,
  };
  if (isDanceId(raw.dance)) look.dance = raw.dance;
  return look;
}

/** Compact JSON: colours equal to an item's default and colours of items not worn are dropped. */
export function serializeStylizedLook(look: StylizedLook, sex: Sex): StylizedLook {
  const worn = new Set(Object.values(look.worn));
  const colors: Record<string, string> = {};
  for (const [k, v] of Object.entries(look.colors)) {
    const item = stylizedItem(sex, k);
    if (item && worn.has(k) && v !== item.default) colors[k] = v;
  }
  return { ...look, colors };
}

// ---- edits --------------------------------------------------------------------------------------------------------------------

/** Wears an item in its slot, or takes the slot off (`null`; refused for the top and the bottom). */
export function wear(look: StylizedLook, sex: Sex, slot: StylizedSlot, itemId: string | null): StylizedLook {
  if (itemId === null) {
    if (REQUIRED_SLOTS.has(slot) || !look.worn[slot]) return look;
    const worn = { ...look.worn };
    delete worn[slot];
    return { ...look, worn };
  }
  const item = stylizedItem(sex, itemId);
  if (!item || item.slot !== slot || look.worn[slot] === itemId) return look;
  return { ...look, worn: { ...look.worn, [slot]: itemId } };
}

export function setItemColor(look: StylizedLook, sex: Sex, itemId: string, color: string): StylizedLook {
  const item = stylizedItem(sex, itemId);
  if (!item || !item.colors.includes(color)) return look;
  return { ...look, colors: { ...look.colors, [itemId]: color } };
}

/** Picks the dance played on the profile page (`null`: none, the idle animation). */
export function setDance(look: StylizedLook, dance: DanceId | null): StylizedLook {
  if (dance === null) {
    if (look.dance === undefined) return look;
    const { dance: _gone, ...rest } = look;
    return rest;
  }
  if (!isDanceId(dance) || look.dance === dance) return look;
  return { ...look, dance };
}

export function setFace(look: StylizedLook, control: FaceControl, value: number): StylizedLook {
  const v = Math.round(Math.min(100, Math.max(0, value)));
  if (look.face[control] === v) return look;
  return { ...look, face: { ...look.face, [control]: v } };
}

/** A random look for one sex (real items of that sex, palette colours, face controls near the average). */
export function randomStylizedLook(sex: Sex, rnd: () => number): StylizedLook {
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
  const look = defaultStylizedLook(sex);
  const face = defaultFace(sex);
  for (const k of FACE_CONTROLS) face[k] = Math.round(Math.min(100, Math.max(0, face[k] + (rnd() + rnd() - 1) * 30)));
  const worn: Partial<Record<StylizedSlot, string>> = {};
  const colors: Record<string, string> = {};
  for (const slot of STYLIZED_SLOTS) {
    const items = stylizedItemsFor(sex, slot);
    if (!items.length) continue;
    const optional = !REQUIRED_SLOTS.has(slot);
    // hair is usually worn; jewellery and accessories now and then
    const chance = slot === 'hair' ? 0.9 : slot === 'shoes' ? 0.95 : 0.35;
    if (optional && rnd() > chance) continue;
    const item = pick(items);
    worn[slot] = item.id;
    if (slot !== 'hair') colors[item.id] = pick(item.colors);
  }
  return {
    ...look,
    skin: pick(STYLIZED_SKINS).id,
    eyes: pick(STYLIZED_EYES).id,
    brow: pick(STYLIZED_DATA[sex].body.browShapes),
    hairColor: pick(STYLIZED_HAIR_COLORS),
    face,
    worn,
    colors,
  };
}

// ---- what the renderer needs ---------------------------------------------------------------------------------------------------

/** Morph influence of a face control (0..100 -> -1..1). */
export function faceInfluence(value: number): number {
  return Math.min(1, Math.max(-1, (value - 50) / 50));
}

/** Items to show, in a stable order (the hair takes the `hat` morph when a cap is worn). */
export function wornItems(look: StylizedLook, sex: Sex): StylizedItemData[] {
  const out: StylizedItemData[] = [];
  for (const slot of STYLIZED_SLOTS) {
    const id = look.worn[slot];
    const item = id ? stylizedItem(sex, id) : undefined;
    if (item) out.push(item);
  }
  return out;
}

export function wearsHat(look: StylizedLook): boolean {
  return !!look.worn.head;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Decodes base64 (no runtime dependency: Hermes, Node and browsers alike). */
export function decodeBase64(s: string): Uint8Array {
  const clean = s.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i + 1 < clean.length; i += 4) {
    const a = B64.indexOf(clean[i]!);
    const b = B64.indexOf(clean[i + 1]!);
    const c = i + 2 < clean.length ? B64.indexOf(clean[i + 2]!) : -1;
    const d = i + 3 < clean.length ? B64.indexOf(clean[i + 3]!) : -1;
    const n = (a << 18) | (b << 12) | ((c < 0 ? 0 : c) << 6) | (d < 0 ? 0 : d);
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (c >= 0 && o < out.length) out[o++] = (n >> 8) & 255;
    if (d >= 0 && o < out.length) out[o++] = n & 255;
  }
  return out;
}

/** 1 for every body triangle hidden under the worn items (union of their bit sets). */
export function hiddenBodyTriangles(items: readonly StylizedItemData[], triangles: number): Uint8Array {
  const hidden = new Uint8Array(triangles);
  for (const item of items) {
    if (!item.hide) continue;
    const bits = decodeBase64(item.hide);
    for (let t = 0; t < triangles; t++) if (bits[t >> 3]! & (1 << (t & 7))) hidden[t] = 1;
  }
  return hidden;
}

/** Index list of the body without the hidden triangles. */
export function visibleBodyIndex(full: ArrayLike<number>, hidden: Uint8Array): Uint32Array {
  const out: number[] = [];
  for (let t = 0; t * 3 < full.length; t++) if (!hidden[t]) out.push(full[3 * t]!, full[3 * t + 1]!, full[3 * t + 2]!);
  return Uint32Array.from(out);
}
