import { SURFACES } from './generated.ts';
import type { Finish } from './types.ts';

export type FinishGroup = 'wood' | 'stone' | 'tile' | 'brick' | 'metal' | 'fabric' | 'leather' | 'paint' | 'wallpaper' | 'glass' | 'ground' | 'roof';
export const FINISH_GROUPS: readonly FinishGroup[] = ['paint', 'wood', 'stone', 'tile', 'brick', 'wallpaper', 'fabric', 'leather', 'metal', 'glass', 'ground', 'roof'];

/** How the shader treats it. */
export type FinishKind = 'solid' | 'glass' | 'water' | 'light' | 'shade' | 'screen' | 'fire' | 'sheer' | 'mirror';

export interface FinishDef {
  group: FinishGroup;
  kind: FinishKind;
  /** Surface pictures (assets/homes/surfaces), or null for a plain one. */
  tex: string | null;
  /** Roughness: of a plain finish, or the factor on the picture's own. */
  rough: number;
  metal: number;
  /** Offered in the pickers? */
  pick: boolean;
}

const F: Record<string, FinishDef> = {};
const add = (group: FinishGroup, names: string, rough = 1, metal = 0, more: Partial<FinishDef> = {}) => {
  for (const n of names.split(' ')) F[n] = { group, kind: 'solid', tex: SURFACES[n] ? n : null, rough, metal, pick: true, ...more };
};
add('paint', 'paint', 0.62);
add('paint', 'plaster clay microcement stucco');
add('wood', 'oak whiteoak ash walnut darkoak greyoak teak cherry rosewood bamboo', 0.85);
add('wood', 'herringbone diagonal planks parquet planksdark laminate slats', 0.9);
add('wood', 'deck');
add('stone', 'carrara calacatta nero marblegrey marblebeige travertine granite slate terrazzo terrazzodark concrete', 0.9);
add('stone', 'stonewall sandstone');
add('tile', 'tilelong tilesquare mosaic checker terracotta bigtiles');
add('brick', 'brick whitebrick');
add('wallpaper', 'damask deco botanic stripes');
add('fabric', 'linen boucle plaid velvet tweed knit denim jacquard carpet');
add('leather', 'leather leatheraged');
add('metal', 'brushed', 0.75, 1);
add('metal', 'blackmetal', 0.42, 0.85);
add('metal', 'brass', 0.26, 1);
add('metal', 'chrome', 0.08, 1);
add('metal', 'copper', 0.3, 1);
add('paint', 'blackgloss', 0.07);
add('paint', 'ceramic', 0.14);
add('paint', 'plastic', 0.45);
add('paint', 'carpaint', 0.2, 0.25, { pick: false });
add('paint', 'wax', 0.45, 0, { pick: false });
add('glass', 'glass', 0.04, 0, { kind: 'glass' });
add('glass', 'water', 0.05, 0, { kind: 'water', pick: false });
add('glass', 'mirror', 0.02, 1, { kind: 'mirror', pick: false });
add('fabric', 'sheer', 0.9, 0, { kind: 'sheer', tex: 'linen', pick: false });
add('fabric', 'jute', 1, 0, { tex: 'tweed' });
add('glass', 'light', 0.5, 0, { kind: 'light', pick: false });
add('glass', 'shade', 0.8, 0, { kind: 'shade', pick: false });
add('glass', 'screen', 0.12, 0, { kind: 'screen', pick: false });
add('glass', 'fire', 1, 0, { kind: 'fire', pick: false });
add('ground', 'grass meadow gravel pavers cobble sand');
add('ground', 'hedge', 1, 0, { pick: false });
add('ground', 'dirt', 1, 0, { tex: 'gravel', pick: false });
add('ground', 'leaf', 0.5, 0, { tex: null, pick: false });
add('ground', 'grassblade', 0.6, 0, { tex: null, pick: false });
add('fabric', 'plume', 0.95, 0, { tex: null, pick: false });
add('roof', 'clayroof slateroof greyroof thatch');
add('roof', 'seamroof', 0.9, 0.7);
for (let i = 1; i <= 8; i++) add('wallpaper', `art${i}`, 0.7, 0, { tex: `art${i}`, pick: false });
/** A model with its own pictures. */
add('paint', 'own', 0.6, 0, { tex: null, pick: false });

export const FINISHES: Readonly<Record<string, FinishDef>> = F;
/** Surfaces without a picture have a colour of their own; every other one is itself under white. */
const NATURAL: Readonly<Record<string, string>> = { brass: '#c9a25c', copper: '#c07a55', chrome: '#dfe2e5', brushed: '#c9ccd0', blackmetal: '#1b1b1d', blackgloss: '#08090b', ceramic: '#f8f7f4', plastic: '#e7e5df', seamroof: '#4a4f54' };
export const naturalColor = (s: string): string => NATURAL[s] ?? '#ffffff';
/** Another surface in place of this one: a colour somebody chose stays, a surface's own colour does not. */
export const reclad = (f: Finish, s: string): Finish => ({ s, c: NATURAL[s] ?? (f.c === naturalColor(f.s) ? '#ffffff' : f.c) });
export const ARTS: readonly string[] = Array.from({ length: 8 }, (_, i) => `art${i + 1}`);

export type Purpose = 'wall' | 'floor' | 'ceiling' | 'outside' | 'roof' | 'item' | 'edge';
const GROUPS: Record<Purpose, readonly FinishGroup[]> = {
  wall: ['paint', 'wallpaper', 'wood', 'stone', 'tile', 'brick', 'fabric', 'metal'],
  floor: ['wood', 'stone', 'tile', 'fabric', 'paint', 'ground'],
  ceiling: ['paint', 'wood', 'metal'],
  outside: ['ground', 'stone', 'wood', 'tile', 'brick'],
  roof: ['roof', 'wood', 'stone', 'metal'],
  item: ['fabric', 'leather', 'wood', 'stone', 'metal', 'paint', 'glass'],
  edge: ['paint', 'stone', 'wood', 'metal', 'brick'],
};
export const groupsFor = (p: Purpose): readonly FinishGroup[] => GROUPS[p];
export const finishesIn = (g: FinishGroup): string[] => Object.keys(F).filter((k) => F[k]!.group === g && F[k]!.pick);

/** Metres per tile of a finish. */
export const tileOf = (s: string): number => SURFACES[F[s]?.tex ?? '']?.[0] ?? 1;

export function rgbOf(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16) || 0;
  const lin = (v: number) => (v / 255) ** 2.2;
  return [lin((n >> 16) & 255), lin((n >> 8) & 255), lin(n & 255)];
}

/** Mean colour in linear light: what a surface throws back into the room. */
export function albedoOf(f: Finish): [number, number, number] {
  const c = rgbOf(f.c);
  const t = SURFACES[F[f.s]?.tex ?? '']?.[1];
  return t ? [c[0] * t[0], c[1] * t[1], c[2] * t[2]] : c;
}

/** Colours that go well together, for every picker. */
export const PALETTE: readonly string[] = [
  '#ffffff', '#f6f1e7', '#ebe2d3', '#d9cbb6', '#c3ae94', '#a58e72', '#7a634c', '#4b3a2d',
  '#f2f1ee', '#dcdcda', '#b9bbbb', '#8d9294', '#5f6669', '#3a4044', '#232629', '#111214',
  '#f3dfd2', '#e3b9a0', '#c98a68', '#b0573b', '#8c3b2a', '#e9c36a', '#d29a3a', '#a86f22',
  '#dfe6d9', '#b5c3a7', '#879a7a', '#5b7057', '#33473a', '#dbe6ea', '#a9c0ca', '#6d8fa0',
  '#3f6277', '#22394a', '#d9d3e3', '#a79bbd', '#6d5f8a', '#efd0d6', '#c98a9a', '#7f3f52',
];
