import { translateDynamic } from '@/core/i18n';

/** Texts of the creator's data, translated by id (`avatarCreator.*`); `__tests__/avatars.test.ts` checks every id has a text. */
export const sexLabel = (id: string) => translateDynamic(`avatarCreator.sex.${id}`);
export const clipLabel = (id: string) => translateDynamic(`avatarCreator.clip.${id}`);
export const clothLabel = (id: string) => translateDynamic(`avatarCreator.cloth.${id}`);
