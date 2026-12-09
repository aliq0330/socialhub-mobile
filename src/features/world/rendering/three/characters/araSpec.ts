/**
 * Pure rules for the "Ara" realistic characters (Ara 3D Gen, MIT code on MakeHuman CC0 data; see `assets/characters/THIRD_PARTY.md`):
 * the clips, the colour palettes and which material takes which colour. No Three.js and no React Native, so it is unit-tested in Node.
 * Material and clip names come from the exported GLBs (`assets/characters/ara/*.glb`, prepared by `tools/characters/prepare_ara_glb.py`).
 * STATUS: verified in a desktop browser only (`UI_ONLY`); never run on a phone.
 */
export const ARA_IDS = ['ara_male', 'ara_female'] as const;
export type AraId = (typeof ARA_IDS)[number];

export function isAraId(id: string): id is AraId {
  return (ARA_IDS as readonly string[]).includes(id);
}

/** Clip names exactly as the GLB carries them. */
export const ARA_CLIPS = ['Idle', 'Walk', 'Run', 'Wave', 'Cheer', 'Dance (groove)', 'Sit idle (chair)', 'Talk'] as const; // i18n-ignore: clip names inside the GLB file
export type AraClip = (typeof ARA_CLIPS)[number];

export type AraRole = 'skin' | 'hair' | 'outfit' | 'shoes';

/** Which colour group a material takes. Materials not listed (eyes, brows, lashes, teeth, tongue) keep their own look. */
export const ARA_MATERIAL_ROLE: Readonly<Record<string, AraRole>> = {
  Skin: 'skin',
  'Skin details': 'skin',
  Hair: 'hair',
  Outfit: 'outfit',
  Shoes: 'shoes',
};

export interface AraSwatch {
  id: string;
  color: string;
}

/** Skin tones multiply the (fair) skin photo, so they can only darken it: the first one is the texture as painted. */
export const ARA_SKIN_TONES: readonly AraSwatch[] = [
  { id: 'fair', color: '#FFFFFF' },
  { id: 'light', color: '#EBCDB4' },
  { id: 'tan', color: '#CFA17A' },
  { id: 'brown', color: '#A87650' },
  { id: 'dark', color: '#80553A' },
  { id: 'deep', color: '#5E3A28' },
];

/** The hair texture is a neutral grey mask (see the prepare script), so these are the visible hair colours, a little lit. */
export const ARA_HAIR_COLORS: readonly AraSwatch[] = [
  { id: 'black', color: '#3A322D' },
  { id: 'darkBrown', color: '#6B4A33' },
  { id: 'brown', color: '#8F6340' },
  { id: 'blonde', color: '#E3C06A' },
  { id: 'red', color: '#C24A2C' },
  { id: 'grey', color: '#C6C6C6' },
  { id: 'blue', color: '#3F72E0' },
  { id: 'pink', color: '#E866A6' },
];

export const ARA_OUTFIT_COLORS: readonly AraSwatch[] = [
  { id: 'original', color: '#FFFFFF' },
  { id: 'red', color: '#E0524A' },
  { id: 'blue', color: '#4A7BE0' },
  { id: 'green', color: '#4FB06A' },
  { id: 'yellow', color: '#E8C547' },
  { id: 'purple', color: '#8D5CD6' },
  { id: 'black', color: '#4A4A4F' },
];

export const ARA_SHOE_COLORS: readonly AraSwatch[] = [
  { id: 'original', color: '#FFFFFF' },
  { id: 'black', color: '#3A3A3E' },
  { id: 'white', color: '#FFFFFF' },
  { id: 'red', color: '#D9534F' },
  { id: 'blue', color: '#4A7BE0' },
];

export interface AraLook {
  skin: string;
  hair: string;
  outfit: string;
  shoes: string;
}

export const ARA_DEFAULT_LOOK: Readonly<AraLook> = { skin: 'fair', hair: 'darkBrown', outfit: 'original', shoes: 'original' };

const PALETTES: Readonly<Record<AraRole, readonly AraSwatch[]>> = { skin: ARA_SKIN_TONES, hair: ARA_HAIR_COLORS, outfit: ARA_OUTFIT_COLORS, shoes: ARA_SHOE_COLORS };

/** The colour a material gets for a look, or null when the material keeps its own colour. An unknown swatch id falls back to the first. */
export function araTintFor(materialName: string, look: AraLook): string | null {
  const role = ARA_MATERIAL_ROLE[materialName];
  if (!role) return null;
  const palette = PALETTES[role];
  return (palette.find((s) => s.id === look[role]) ?? palette[0]!).color;
}

/**
 * The painted textures are dark (denim, black leggings, deep skin): a plain multiply would turn a "red" shirt maroon. A tint other than
 * white is brightened by this factor; white keeps the texture exactly as painted.
 */
export const ARA_ROLE_GAIN: Readonly<Record<AraRole, number>> = { skin: 1.6, hair: 1, outfit: 4, shoes: 3 };

export function araGainFor(materialName: string, tint: string): number {
  const role = ARA_MATERIAL_ROLE[materialName];
  if (!role || tint.toUpperCase() === '#FFFFFF') return 1;
  return ARA_ROLE_GAIN[role];
}

export interface AraManifestEntry {
  file?: string;
  alphaMode: 'OPAQUE' | 'MASK' | 'BLEND';
  alphaCutoff: number;
  doubleSided: boolean;
  color: [number, number, number];
}
export type AraManifest = Readonly<{ id: string; materials: Readonly<Record<string, AraManifestEntry>> }>;
