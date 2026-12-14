import type { AvatarCreatorConfig } from '../engine/types';
import { createAvatarRig, type AvatarRig } from './avatarRig';
import { createStylizedRig } from './stylizedRig';

/** Which model draws a config: the stylized avatar when the config has a stylized look, else the classic creator model. */
export function rigKindOf(config: AvatarCreatorConfig): AvatarRig['kind'] {
  return config.stylized ? 'stylized' : 'classic';
}

/** A rig can be reused for a new config only when this key is unchanged (same sex, same kind of model). */
export function rigKeyOf(config: AvatarCreatorConfig): string {
  return `${config.sex}:${rigKindOf(config)}`;
}

export function rigKeyOfRig(rig: AvatarRig): string {
  return `${rig.sex}:${rig.kind}`;
}

/** Builds the rig that draws this config (call `apply(config)` on it next). */
export function createRigFor(config: AvatarCreatorConfig): Promise<AvatarRig> {
  return config.stylized ? createStylizedRig(config.sex) : createAvatarRig(config.sex);
}
