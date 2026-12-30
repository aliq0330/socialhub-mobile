import { useCallback, useMemo, useRef } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';

import { useStyles, withAlpha, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';

import { createTagKeeper, tagWidth, type TagSpace } from './tags';

const createStyles = (t: Theme) => ({
  fill: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden' as const },
  tag: { position: 'absolute' as const, left: 0, top: 0, width: 120, height: 18, marginLeft: -60, marginTop: -18, alignItems: 'center' as const, justifyContent: 'center' as const },
  text: { fontSize: 12, lineHeight: 15, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, overflow: 'hidden' as const, backgroundColor: withAlpha(t.colors.background, 0.66) },
});

export interface NameTag { text: string; color: string; /** Another ground for this name. */ ground?: string }

/** Where the names are. The scene gives the places of the heads to `put` once per picture. */
export function useNameTags(tags: readonly (NameTag | null)[], space: { w: number; h: number; top: number; first: number }) {
  const places = useSharedValue<number[]>([]);
  const keep = useMemo(() => createTagKeeper(), []);
  const room = useRef<TagSpace>({ ...space, wide: [] });
  room.current = { ...space, wide: tags.map((n) => (n ? tagWidth(n.text) : 0)) };
  const put = useCallback((heads: readonly number[]) => { places.value = keep(heads, room.current); }, [places, keep]);
  return { places, put };
}

function Tag({ i, tag, places, w, h }: { i: number; tag: NameTag; places: SharedValue<number[]>; w: number; h: number }) {
  const styles = useStyles(createStyles);
  const at = useAnimatedStyle(() => { const p = places.value; const on = p[i * 3 + 2] ?? 0; return { opacity: on, transform: [{ translateX: on > 0 ? p[i * 3]! * w : -400 }, { translateY: on > 0 ? p[i * 3 + 1]! * h : -400 }] }; });
  return <Animated.View style={[styles.tag, at]} pointerEvents="none"><Text variant="captionStrong" numberOfLines={1} style={[styles.text, { color: tag.color }, tag.ground ? { backgroundColor: tag.ground } : null]}>{tag.text}</Text></Animated.View>;
}

/** The names over the heads of a match, one for every seat (`null` = none). */
export function NameTags({ tags, places, w, h }: { tags: readonly (NameTag | null)[]; places: SharedValue<number[]>; w: number; h: number }) {
  const styles = useStyles(createStyles);
  return <View style={styles.fill} pointerEvents="none">{tags.map((n, i) => (n ? <Tag key={i} i={i} tag={n} places={places} w={w} h={h} /> : null))}</View>;
}
