/**
 * Pure rules for the SocialHub original characters (Blender-built, see `avatar-pack/`): which meshes each outfit preset shows
 * and which clips exist. No Three.js and no React Native, so it is unit-tested in Node. Names are the glTF *node* names (Three.js names a mesh after its node, not after the glTF mesh), from the
 * exported GLBs (`assets/characters/socialhub/*.glb`, prepared by `tools/characters/prepare_socialhub_glb.py`).
 * STATUS: mockup quality (`UI_ONLY`); never run on a phone.
 */
export const SOCIALHUB_IDS = ['sh_male', 'sh_female'] as const;
export type SocialHubId = (typeof SOCIALHUB_IDS)[number];

export const SOCIALHUB_OUTFITS = ['casual', 'hoodie', 'formal', 'leather', 'sport', 'jacket', 'gown'] as const;
export type SocialHubOutfit = (typeof SOCIALHUB_OUTFITS)[number];

/** Meshes that are always drawn: body, eyes. */
export const SOCIALHUB_ALWAYS: Readonly<Record<SocialHubId, readonly string[]>> = {
  sh_male: ['SH_Male_Body', 'SH_Male_EyeL', 'SH_Male_EyeR'],
  sh_female: ['SH_Female_Body', 'SH_Female_EyeL', 'SH_Female_EyeR'],
};

/** Outfit presets per character: the garment, hair and accessory meshes shown together. */
export const SOCIALHUB_PRESETS: Readonly<Record<SocialHubId, Readonly<Partial<Record<SocialHubOutfit, readonly string[]>>>>> = {
  sh_male: {
    casual: ['SH_Male_Tee_White', 'SH_Male_Jeans_Blue', 'SH_Male_Sneakers_White', 'SH_Male_Hair_Short_Black'],
    hoodie: ['SH_Male_Hoodie_Grey', 'SH_Male_Pants_Cargo_Black', 'SH_Male_Boots_Black', 'SH_Male_Hair_Wavy_Brown'],
    formal: ['SH_Male_Blazer_Navy', 'SH_Male_Jeans_Blue', 'SH_Male_Boots_Black', 'SH_Male_Hair_Short_Black', 'SH_Male_Watch'],
    leather: ['SH_Male_Jacket_Leather_Black', 'SH_Male_Tee_White', 'SH_Male_Jeans_Blue', 'SH_Male_Sneakers_White', 'SH_Male_Hair_Wavy_Brown', 'SH_Male_Chain'],
    sport: ['SH_Male_Tee_White', 'SH_Male_Shorts_Khaki', 'SH_Male_Sneakers_White', 'SH_Male_Hair_Short_Black', 'SH_Male_Watch'],
  },
  sh_female: {
    casual: ['SH_Female_CropTop_Black', 'SH_Female_Jeans_Blue', 'SH_Female_Sneakers_White', 'SH_Female_Hair_Bun_DarkBrown', 'SH_Female_Earrings'],
    formal: ['SH_Female_Blouse_White', 'SH_Female_Skirt_Pleated_Black', 'SH_Female_Boots_Black', 'SH_Female_Hair_Bun_DarkBrown', 'SH_Female_Necklace'],
    jacket: ['SH_Female_Jacket_Beige', 'SH_Female_CropTop_Black', 'SH_Female_Pants_Cargo_Black', 'SH_Female_Boots_Black', 'SH_Female_Hair_Bun_DarkBrown', 'SH_Female_Earrings'],
    gown: ['SH_Female_Gown_Wedding_White', 'SH_Female_Hair_Bun_DarkBrown', 'SH_Female_Earrings', 'SH_Female_Necklace'],
  },
};

export const SOCIALHUB_CLIPS = ['Idle', 'Walking', 'Running', 'Waving', 'Dancing', 'Celebrating', 'Sitting'] as const; // i18n-ignore: clip names inside the GLB file
export type SocialHubClip = (typeof SOCIALHUB_CLIPS)[number];

/** Material (by name) that receives the separate eye texture file. */
export const SOCIALHUB_EYE_MATERIAL: Readonly<Record<SocialHubId, string>> = { sh_male: 'SH_Male_Eye', sh_female: 'SH_Female_Eye' };

export function isSocialHubId(id: string): id is SocialHubId {
  return (SOCIALHUB_IDS as readonly string[]).includes(id);
}

/** The outfits a character really offers, in display order. */
export function socialHubOutfits(id: SocialHubId): SocialHubOutfit[] {
  return SOCIALHUB_OUTFITS.filter((o) => SOCIALHUB_PRESETS[id][o] !== undefined);
}

/** Whether a mesh is drawn for the chosen outfit. Unknown meshes are hidden: every garment is listed in a preset, so an unlisted mesh is a garment of another outfit. */
export function isSocialHubPartVisible(id: SocialHubId, meshName: string, outfit: SocialHubOutfit): boolean {
  if (SOCIALHUB_ALWAYS[id].includes(meshName)) return true;
  return (SOCIALHUB_PRESETS[id][outfit] ?? []).includes(meshName);
}
