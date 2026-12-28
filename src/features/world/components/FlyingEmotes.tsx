import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { useStyles, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';
import { ReactionArt } from '@/shared/venue/EmoteArt';

import { FLIGHT_MS, addFlying, stillFlying, type Flying } from '../engine/flying';
import type { WorldEngineEvent } from '../engine/worldEngine';
import { useFreshEvents } from '../hooks/useFreshEvents';

const RISE = 210;
const ART = 40;

const createStyles = (t: Theme) => ({
  one: { position: 'absolute' as const, bottom: 0, width: 96, alignItems: 'center' as const, gap: 2 },
  disc: { width: ART + 8, height: ART + 8, borderRadius: ART / 2 + 4, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.onPhoto },
  tag: { maxWidth: 96, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: t.colors.hud },
  name: { color: t.colors.onHud, fontSize: 11, lineHeight: 14 },
});

function One({ f, name, width }: { f: Flying; name: string; width: number }) {
  const styles = useStyles(createStyles);
  const still = useReducedMotion();
  const way = useSharedValue(0);
  useEffect(() => {
    way.value = withTiming(1, { duration: FLIGHT_MS, easing: Easing.out(Easing.quad) });
  }, [way]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, way.value * 10, (1 - way.value) * 4),
    transform: still ? [{ translateY: -RISE / 2 }] : [{ translateY: -RISE * way.value }, { translateX: Math.sin(way.value * 7 + f.lane * 6) * 9 }, { scale: 0.7 + Math.min(0.3, way.value * 3) }],
  }));
  return (
    <Animated.View style={[styles.one, { left: f.lane * Math.max(0, width - 96) }, style]}>
      <View style={styles.disc}><ReactionArt id={f.emoteId} size={ART} /></View>
      <View style={styles.tag}><Text variant="captionStrong" numberOfLines={1} style={styles.name}>{f.times > 1 ? `×${f.times}` : name}</Text></View>
    </Animated.View>
  );
}

/** What spectators send: they have no head it could stand over, so it flies up at the side. */
export function FlyingEmotes({ events, nameOf, left, bottom, width }: { events: readonly WorldEngineEvent[]; nameOf: (id: string) => string; left: number; bottom: number; width: number }) {
  const [up, setUp] = useState<Flying[]>([]);
  useFreshEvents(events, (e) => {
    if (e.type === 'watch_emote') setUp((list) => addFlying(list, e, Date.now()));
  });
  const some = up.length > 0;
  useEffect(() => {
    if (!some) return undefined;
    const id = setInterval(() => setUp((list) => stillFlying(list, Date.now())), 500);
    return () => clearInterval(id);
  }, [some]);
  if (!some) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left, bottom, width, height: RISE + 70 }}>
      {up.map((f) => <One key={f.key} f={f} name={nameOf(f.userId)} width={width} />)}
    </View>
  );
}
