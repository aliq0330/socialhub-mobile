import { memo, useCallback, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Image, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { venueCardArt } from '@/core/venueArt';
import { Avatar, Icon, Text } from '@/shared/components';

import { MOST_SIGNS, type PlacedSign, type Sign, type SignSize } from '../engine/labels';

const BOX = { w: 240, h: 60 };

const createStyles = (t: Theme) => ({
  slot: { position: 'absolute' as const, left: 0, top: 0, width: BOX.w, height: BOX.h, alignItems: 'center' as const, justifyContent: 'flex-end' as const },
  zone: { borderRadius: 14, paddingHorizontal: 12, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.inverse },
  zoneSmall: { height: 28, borderRadius: 11, paddingHorizontal: 9 },
  area: { backgroundColor: t.colors.primary },
  soon: { backgroundColor: t.colors.surfaceSecondary },
  pin: { alignItems: 'center' as const },
  venue: { height: 44, borderRadius: 16, padding: 5, paddingRight: 12, gap: 8, flexDirection: 'row' as const, alignItems: 'center' as const, backgroundColor: t.colors.inverse },
  venueRound: { width: 44, borderRadius: 22, padding: 2, paddingRight: 2, justifyContent: 'center' as const },
  picture: { width: 34, height: 34, borderRadius: 11 },
  pictureRound: { width: 40, height: 40, borderRadius: 20 },
  foot: { width: 0, height: 0, borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 6, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: t.colors.inverse },
  plot: { height: 26, borderRadius: 13, paddingHorizontal: 9, gap: 4, flexDirection: 'row' as const, alignItems: 'center' as const, backgroundColor: t.colors.primary },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: t.colors.inverse, backgroundColor: t.colors.primary },
  home: { height: 30, borderRadius: 15, padding: 3, paddingRight: 10, gap: 6, flexDirection: 'row' as const, alignItems: 'center' as const, backgroundColor: t.colors.inverse },
  friend: { width: 34, height: 34, borderRadius: 17, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.inverse },
  mine: { height: 34, borderRadius: 17, paddingHorizontal: 12, gap: 6, flexDirection: 'row' as const, alignItems: 'center' as const, backgroundColor: t.colors.primary },
  live: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.success },
  liveRound: { position: 'absolute' as const, right: -5, top: -5 },
});

/** The number of people inside, on a venue or a home. */
function Live({ count, round }: { count: number; round?: boolean }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={[styles.live, round && styles.liveRound]}>
      <Text variant="captionStrong" style={{ fontSize: 11, lineHeight: 14, color: colors.onPrimary }}>
        {count > 99 ? '99+' : count}
      </Text>
    </View>
  );
}

function SignFace({ sign, size, selected }: { sign: Sign; size: SignSize; selected: boolean }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const on = selected ? { backgroundColor: colors.primary } : null;
  const ink = selected ? colors.onPrimary : colors.onInverse;
  if (sign.kind === 'venue') {
    const round = size !== 'full';
    const people = Number(sign.note ?? 0);
    return (
      <View style={styles.pin}>
        <View style={[styles.venue, round && styles.venueRound, on]}>
          <Image source={venueCardArt(sign.id.slice(2))} style={round ? styles.pictureRound : styles.picture} accessibilityIgnoresInvertColors />
          {round ? null : (
            <Text variant="bodyStrong" numberOfLines={1} style={{ fontSize: 13, color: ink }}>
              {sign.title}
            </Text>
          )}
          {people > 0 ? <Live count={people} round={round} /> : null}
        </View>
        <View style={[styles.foot, selected && { borderTopColor: colors.primary }]} />
      </View>
    );
  }
  if (sign.kind === 'friend') {
    return (
      <View style={styles.pin}>
        <View style={styles.friend}>
          <Avatar name={sign.title} userId={sign.person} uri={sign.picture ?? null} size={28} />
        </View>
        <View style={styles.foot} />
      </View>
    );
  }
  if (sign.kind === 'plot') {
    if (size === 'dot') return <View style={styles.dot} />;
    return (
      <View style={[styles.plot, selected && { backgroundColor: colors.inverse }]}>
        {sign.note ? <Icon name="coin" size={13} color={selected ? colors.onInverse : colors.onPrimary} /> : null}
        <Text variant="bodyStrong" numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: selected ? colors.onInverse : colors.onPrimary }}>
          {sign.title}
        </Text>
      </View>
    );
  }
  if (sign.kind === 'mine' || sign.kind === 'home' || sign.kind === 'building') {
    const mine = sign.kind === 'mine';
    const people = Number(sign.note ?? 0);
    return (
      <View style={styles.pin}>
        <View style={[mine ? styles.mine : styles.home, sign.kind === 'building' && !sign.picture && { paddingLeft: 9 }, on]}>
          {mine ? <Icon name="home" size={15} color={colors.onPrimary} /> : sign.kind === 'building' && !sign.picture ? <Icon name="building" size={16} color={ink} /> : <Avatar name={sign.title} userId={sign.person} uri={sign.picture ?? null} size={24} />}
          <Text variant="bodyStrong" numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, maxWidth: 130, color: mine ? colors.onPrimary : ink }}>
            {sign.title}
          </Text>
          {people > 0 ? <Live count={people} /> : null}
        </View>
        <View style={[styles.foot, (mine || selected) && { borderTopColor: colors.primary }]} />
      </View>
    );
  }
  const area = sign.kind === 'area';
  const soon = sign.kind === 'soon';
  const text = area ? colors.onPrimary : soon ? colors.text : colors.onInverse;
  return (
    <View style={[styles.zone, area && styles.area, soon && styles.soon, size !== 'full' && styles.zoneSmall]}>
      <Text variant="bodyStrong" numberOfLines={1} style={{ fontSize: size === 'full' ? 14 : 12, lineHeight: 17, color: text }}>
        {sign.title}
      </Text>
      {size === 'full' && sign.note ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {soon ? <Icon name="clock" size={11} color={text} /> : null}
          <Text variant="caption" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14, color: text }}>
            {sign.note}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
const Face = memo(SignFace);

/** One place of the layer: the picture inside changes rarely, where it stands changes with every frame and never passes through React. */
function Slot({ index, at, children }: { index: number; at: SharedValue<number[]>; children: React.ReactNode }) {
  const styles = useStyles(createStyles);
  const place = useAnimatedStyle(() => {
    const a = at.value;
    const alpha = a[index * 3 + 2] ?? 0;
    return { opacity: alpha, transform: [{ translateX: (a[index * 3] ?? -999) - BOX.w / 2 }, { translateY: (a[index * 3 + 1] ?? -999) - BOX.h + (1 - alpha) * 6 }] };
  });
  return <Animated.View style={[styles.slot, place]}>{children}</Animated.View>;
}

export interface SignLayerHandle {
  show(placed: readonly PlacedSign[]): void;
}
type Held = { sign: Sign; size: SignSize } | null;

/** The signs over the map. They take no touches: the map underneath finds the sign under a finger. */
export function SignLayer({ ref, selected }: { ref: Ref<SignLayerHandle>; selected: string | null }) {
  const at = useSharedValue<number[]>([]);
  const [held, setHeld] = useState<Held[]>([]);
  const now = useRef<Held[]>([]);
  const show = useCallback(
    (placed: readonly PlacedSign[]) => {
      const list = now.current;
      let changed = false;
      const here = new Set(placed.map((p) => p.sign.id));
      for (let i = 0; i < list.length; i++) {
        if (list[i] && !here.has(list[i]!.sign.id)) {
          list[i] = null;
          changed = true;
        }
      }
      const spots = new Array<number>(MOST_SIGNS * 3).fill(0);
      for (const p of placed) {
        let i = list.findIndex((h) => h?.sign.id === p.sign.id);
        if (i < 0) {
          i = list.findIndex((h) => h === null);
          if (i < 0) i = list.length;
        }
        const old = list[i];
        if (!old || old.sign !== p.sign || old.size !== p.size) {
          list[i] = { sign: p.sign, size: p.size };
          changed = true;
        }
        spots[i * 3] = Math.round(p.x * 2) / 2;
        spots[i * 3 + 1] = Math.round(p.y * 2) / 2;
        spots[i * 3 + 2] = p.alpha;
      }
      at.value = spots;
      if (changed) setHeld([...list]);
    },
    [at],
  );
  useImperativeHandle(ref, () => ({ show }), [show]);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden' }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {held.map((h, i) => (
        <Slot key={i} index={i} at={at}>
          {h ? <Face sign={h.sign} size={h.size} selected={selected === h.sign.id} /> : null}
        </Slot>
      ))}
    </View>
  );
}
