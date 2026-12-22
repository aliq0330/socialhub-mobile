import { Image, type ImageSourcePropType } from 'react-native';

import { ART } from '@/core/art';
import { Text } from '@/shared/components';

import type { REACTION_EMOJIS } from '../domain/reactions';

/** How the app draws each reaction (Limo's faces). The emoji itself is what is stored and sent, so nothing changes on the server. */
const PICTURES: Record<(typeof REACTION_EMOJIS)[number], ImageSourcePropType> = {
  '❤️': require('../../../../assets/art/limo/love.webp') as ImageSourcePropType,
  '😂': require('../../../../assets/art/limo/laugh.webp') as ImageSourcePropType,
  '😮': require('../../../../assets/art/limo/shock.webp') as ImageSourcePropType,
  '😢': require('../../../../assets/art/limo/cry.webp') as ImageSourcePropType,
  '👏': require('../../../../assets/art/limo/clap.webp') as ImageSourcePropType,
  '👍': require('../../../../assets/art/limo/like.webp') as ImageSourcePropType,
  '🔥': ART.flame,
};

/** One reaction as a picture; an emoji this version does not know is written as it is. */
export function ReactionPicture({ emoji, size }: { emoji: string; size: number }) {
  const picture = (PICTURES as Partial<Record<string, ImageSourcePropType>>)[emoji];
  return picture ? <Image source={picture} accessibilityIgnoresInvertColors style={{ width: size, height: size }} /> : <Text variant="caption">{emoji}</Text>;
}
