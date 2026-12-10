import { translateDynamic } from '@/core/i18n';

import { CLIP_KEY, type CreatorClip } from './engine/expressions';

/**
 * Texts of the creator's data (sliders, items, colours, presets), translated by id. Every id has a key in
 * `avatarCreator.*` in both languages; `creatorI18n.test.ts` fails when one is missing.
 */
export const sliderLabel = (id: string) => translateDynamic(`avatarCreator.slider.${id}`);
export const groupLabel = (id: string) => translateDynamic(`avatarCreator.group.${id}`);
export const categoryLabel = (id: string) => translateDynamic(`avatarCreator.category.${id}`);
export const itemLabel = (id: string) => translateDynamic(`avatarCreator.item.${id}`);
export const facePresetLabel = (id: string) => translateDynamic(`avatarCreator.facePreset.${id}`);
export const bodyPresetLabel = (id: string) => translateDynamic(`avatarCreator.bodyPreset.${id}`);
export const sexLabel = (id: string) => translateDynamic(`avatarCreator.sex.${id}`);
export const skinTintLabel = (id: string) => translateDynamic(`avatarCreator.skinTint.${id}`);
export const hairColorLabel = (id: string) => translateDynamic(`avatarCreator.hairColor.${id}`);
export const eyeColorLabel = (id: string) => translateDynamic(`avatarCreator.eyeColor.${id}`);
export const clothingColorLabel = (id: string) => translateDynamic(`avatarCreator.clothingColor.${id}`);
export const expressionLabel = (id: string) => translateDynamic(`avatarCreator.expression.${id}`);
export const clipLabel = (clip: CreatorClip) => translateDynamic(`avatarCreator.clip.${CLIP_KEY[clip]}`);
/** Skin texture ids end in the sex (`young_african_male`); the text is the same for both. */
export const skinTextureKey = (id: string) => id.replace(/_(male|female)$/, '');
export const skinTextureLabel = (id: string) => translateDynamic(`avatarCreator.skinTexture.${skinTextureKey(id)}`);
