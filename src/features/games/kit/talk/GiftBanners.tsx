import { useEffect, useRef, useState, type RefObject } from 'react';
import { Image, View } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInLeft, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { displayText, useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { giftArt, useEconomyLabels } from '@/features/rewards';
import { Avatar, Text } from '@/shared/components';

import type { Person, RoomGift } from '../../engine/types';
import { personName } from '../../labels';

const createStyles = (t: Theme) => ({
  list: { position: 'absolute' as const, left: 0, right: 0, alignItems: 'center' as const, gap: 6 },
  one: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 9, maxWidth: 330, paddingLeft: 5, paddingRight: 14, height: 48, borderRadius: 24, borderWidth: 1.5, borderColor: t.colors.primary, backgroundColor: withAlpha(t.colors.surfaceRaised, 0.96) },
  words: { flexShrink: 1, minWidth: 0 },
  picture: { width: 40, height: 40 },
});

const SHOWN_MS = 4200;
const MOST = 2;

/** Gifts slide in where everybody in the room sees them; a row counts up in its own strip. */
export function GiftBanners({ gift, known, me }: { gift?: RefObject<((g: RoomGift) => void) | null>; known: RefObject<ReadonlyMap<string, Person>>; me: string | null }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const theme = useTheme();
  const labels = useEconomyLabels();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const [shown, setShown] = useState<RoomGift[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    if (!gift) return undefined;
    const all = timers.current;
    gift.current = (g) => {
      setShown((list) => {
        const old = list.find((x) => x.row === g.row);
        // Hints can overtake each other: a row never counts backwards.
        if (old) return old.total >= g.total ? list : list.map((x) => (x === old ? g : x));
        return [...list, g].slice(-MOST);
      });
      clearTimeout(all.get(g.row));
      all.set(g.row, setTimeout(() => { all.delete(g.row); setShown((list) => list.filter((x) => x.row !== g.row)); }, SHOWN_MS));
    };
    return () => { gift.current = null; for (const id of all.values()) clearTimeout(id); all.clear(); };
  }, [gift]);
  if (shown.length === 0) return null;
  const name = (id: string) => (id === me ? t('games.results.you') : personName(known.current.get(id)));
  return (
    <View style={[styles.list, { top: insets.top + 62 }]} pointerEvents="none">
      {shown.map((g) => {
        const from = known.current.get(g.from);
        return (
          <Animated.View key={g.row} entering={still ? FadeIn : SlideInLeft.springify().damping(16)} exiting={FadeOut} style={styles.one} accessible accessibilityLiveRegion="polite" accessibilityLabel={t('games.talk.row', { from: name(g.from), to: name(g.to), count: g.total, gift: labels.gift(g.gift) })}>
            <Avatar name={personName(from)} userId={g.from} uri={from?.avatarUrl ?? null} size={38} />
            <View style={styles.words}>
              <Text variant="captionStrong" numberOfLines={1}>{name(g.from)}</Text>
              <Text variant="caption" tone="secondary" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14 }}>{t('games.talk.forWhom', { name: name(g.to) })}</Text>
            </View>
            <Image source={giftArt(g.gift)} accessibilityIgnoresInvertColors style={styles.picture} />
            <Animated.View key={g.total} entering={still ? undefined : ZoomIn.springify().damping(12)}>
              <Text style={[displayText(theme), { color: theme.colors.primaryInk, fontSize: 25, lineHeight: 32 }]}>{`×${g.total}`}</Text>
            </Animated.View>
          </Animated.View>
        );
      })}
    </View>
  );
}
