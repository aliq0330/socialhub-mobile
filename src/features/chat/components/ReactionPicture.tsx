import { Text } from '@/shared/components';

import { stickerForEmoji } from '../domain/stickers';
import { StickerView } from './StickerView';

/**
 * One reaction as Catpa's sticker, moving. The emoji itself is what is stored and sent; one that this version does not know is written
 * as it is. `loops` and `run`: see `StickerView`.
 */
export function ReactionPicture({ emoji, size, loops, run }: { emoji: string; size: number; loops?: number; run?: number }) {
  const sticker = stickerForEmoji(emoji);
  return sticker ? <StickerView id={sticker} size={size} loops={loops} run={run} /> : <Text variant="caption">{emoji}</Text>;
}
