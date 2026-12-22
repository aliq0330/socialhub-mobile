import type { Theme } from '@/core/theme';
import type { IconName } from '@/shared/components';

type Cover = keyof Theme['colors']['covers'];

/** What the slot of an item looks like on its tile. */
const LOOKS: { match: RegExp; icon: IconName; cover: Cover }[] = [
  { match: /title/, icon: 'trophy', cover: 'coin' },
  { match: /badge/, icon: 'heart', cover: 'words' },
  { match: /theme|emote|sticker/, icon: 'smile', cover: 'trivia' },
  { match: /trail|wheel|effect/, icon: 'target', cover: 'racing' },
  { match: /table|cloth|tile|board|frame/, icon: 'cube-outline', cover: 'okey' },
  { match: /paint|color|livery|skin/, icon: 'palette', cover: 'memory' },
  { match: /vehicle|car/, icon: 'car', cover: 'racing' },
  { match: /runner|character|outfit/, icon: 'play', cover: 'subway' },
];

export function itemLook(slot: string, category: string): { icon: IconName; cover: Cover } {
  const text = `${slot} ${category}`;
  return LOOKS.find((l) => l.match.test(text)) ?? { icon: 'gift', cover: 'memory' };
}
