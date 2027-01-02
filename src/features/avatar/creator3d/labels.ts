import { translateDynamic } from '@/core/i18n';

/** Texts of the creator's data, translated by id (`avatarCreator.*`); `__tests__/avatars.test.ts` checks every id has a text. */
export const sexLabel = (id: string) => translateDynamic(`avatarCreator.sex.${id}`);
export const clipLabel = (id: string) => translateDynamic(`avatarCreator.clip.${id}`);
export const clothLabel = (id: string) => translateDynamic(`avatarCreator.cloth.${id}`);
export const clothSlotLabel = (slot: string) => translateDynamic(`avatarCreator.clothSlot.${slot}`);
export const costumeLabel = (id: string) => translateDynamic(`avatarCreator.costume.${id}`);
export const faceShortLabel = (id: string) => translateDynamic(`avatarCreator.faceShort.${id}`);
export const wingLabel = (id: string) => translateDynamic(`avatarCreator.wing.${id}`);
export const faceModelLabel = (id: string) => translateDynamic(`avatarCreator.faceModel.${id}`);
export const faceSliderLabel = (id: string) => translateDynamic(`avatarCreator.face.${id}`);
export const faceGroupLabel = (id: string) => translateDynamic(`avatarCreator.faceGroup.${id}`);
export const eyeColorLabel = (id: string) => translateDynamic(`avatarCreator.eyeColor.${id}`);
export const browColorLabel = (id: string) => translateDynamic(`avatarCreator.browColor.${id}`);
export const lipColorLabel = (id: string) => translateDynamic(`avatarCreator.lipColor.${id}`);
export const extraKindLabel = (key: string) => translateDynamic(`avatarCreator.extraKind.${key}`);
export const extraLabel = (key: string, id: string) => translateDynamic(`avatarCreator.extra.${key}.${id}`);
export const tintLabel = (id: string) => translateDynamic(`avatarCreator.tint.${id}`);
export const skinToneLabel = (id: string) => translateDynamic(`avatarCreator.skinTone.${id}`);
export const hairColorLabel = (id: string) => translateDynamic(`avatarCreator.hairColor.${id}`);
export const clothKindLabel = (id: string) => translateDynamic(`avatarCreator.clothKind.${id}`);
