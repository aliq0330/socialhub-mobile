import { memo, type ReactNode } from 'react';
import { Image, Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withSequence, withTiming, type DerivedValue, type SharedValue } from 'react-native-reanimated';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';

import { isDay, type SkyHour } from '../engine/sky';
import { STREET_PICTURES } from './pictures';
import { useAnimalSound } from './useAnimalSound';

type Clock = SharedValue<number>;

/** A strip of pictures of one movement, showing the one that `frame` says. */
function Strip({ picture, count, size, frame }: { picture: 'owl' | 'sparrow'; count: number; size: number; frame: DerivedValue<number> }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: -frame.value * size }] }));
  return (
    <View style={{ width: size, height: size, overflow: 'hidden' }}>
      <Animated.View style={style}><Image source={STREET_PICTURES[picture]} style={{ width: size * count, height: size }} fadeDuration={0} /></Animated.View>
    </View>
  );
}

const OWL = 50;
/** The owl on the arm of a lamp: blinks, turns its head, and when it is touched it calls and spreads its wings. */
function Owl({ clock }: { clock: Clock }) {
  const t = useT();
  const say = useAnimalSound('owl');
  const poke = useSharedValue(0);
  const frame = useDerivedValue<number>(() => {
    if (poke.value > 0 && poke.value < 1) return Math.floor(poke.value * 9) % 2 ? 5 : 4;
    const s = clock.value % 13;
    if ((s > 2 && s < 2.16) || (s > 6.6 && s < 6.76) || (s > 11 && s < 11.16) || (s > 11.35 && s < 11.5)) return 1;
    return s > 4 && s < 5.7 ? 2 : s > 8 && s < 9.9 ? 3 : 0;
  });
  const hop = useAnimatedStyle(() => ({ transform: [{ translateY: -9 * Math.sin(Math.PI * poke.value) }] }));
  const touch = () => {
    say();
    poke.value = 0;
    poke.value = withTiming(1, { duration: 1150, easing: Easing.linear });
  };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('map.street.owl')} hitSlop={6} onPress={touch} style={{ position: 'absolute', left: 14, bottom: 104 - OWL * 0.1 }}>
      <Animated.View style={hop}><Strip picture="owl" count={6} size={OWL} frame={frame} /></Animated.View>
    </Pressable>
  );
}

const SPARROW = 34;
/** The sparrow at the same place by day: nods, and flies away when it is touched; after a while it is back. */
function Sparrow({ clock }: { clock: Clock }) {
  const t = useT();
  const say = useAnimalSound('sparrow');
  // 0 sits, up to 1 flies away, up to 2 comes back
  const way = useSharedValue(0);
  const frame = useDerivedValue<number>(() => {
    if (way.value > 0 && way.value < 2) return 2 + (Math.floor(way.value * 26) % 2);
    const s = clock.value % 7;
    return (s > 1.5 && s < 1.8) || (s > 2 && s < 2.25) || (s > 5.2 && s < 5.6) ? 1 : 0;
  });
  const fly = useAnimatedStyle(() => {
    const w = way.value;
    const k = w <= 1 ? w : 2 - w;
    const s = clock.value % 7;
    const hop = w === 0 && s > 4 && s < 4.3 ? Math.sin(((s - 4) / 0.3) * Math.PI) * 5 : 0;
    // away to the right, back from the left
    return { opacity: k > 0.92 ? 0 : 1, transform: [{ translateX: (w <= 1 ? 260 : -160) * k * k }, { translateY: -190 * k - hop }] };
  });
  const touch = () => {
    if (way.value !== 0) return;
    say();
    way.value = withSequence(withTiming(1, { duration: 1500, easing: Easing.in(Easing.quad) }), withDelay(8000, withTiming(2, { duration: 1700, easing: Easing.out(Easing.quad) })), withTiming(0, { duration: 0 }));
  };
  return (
    <Animated.View style={[{ position: 'absolute', left: 18, bottom: 104 - SPARROW * 0.18 }, fly]}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('map.street.sparrow')} hitSlop={10} onPress={touch}>
        <Strip picture="sparrow" count={4} size={SPARROW} frame={frame} />
      </Pressable>
    </Animated.View>
  );
}

/** A moth around a lamp. */
function Moth({ clock, no, color }: { clock: Clock; no: number; color: string }) {
  const style = useAnimatedStyle(() => {
    const a = clock.value * (2.1 + no * 0.5) + no * 2.4;
    return { transform: [{ translateX: Math.cos(a) * (17 + 5 * Math.sin(a * 0.7)) }, { translateY: Math.sin(a * 1.3) * 13 }, { scaleX: 0.35 + 0.65 * Math.abs(Math.sin(clock.value * 16 + no)) }] };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: 9, bottom: 136 }, style]}>
      <Image source={STREET_PICTURES.butterfly} style={{ width: 8, height: 8, tintColor: color }} fadeDuration={0} />
    </Animated.View>
  );
}

interface LampProps {
  hour: SkyHour;
  clock: Clock;
  /** An owl or a sparrow lives on this one. */
  animal: boolean;
  /** Moths fly here: only at the lamps one sees. */
  near: boolean;
}
/** A lamp of the street: dark by day, at night with its light on the pavement and moths around it. */
export const StreetLamp = memo(function StreetLamp({ hour, clock, animal, near }: LampProps) {
  const c = useTheme().colors.street[hour];
  const day = isDay(hour);
  return (
    <View pointerEvents="box-none" style={{ width: 26, height: 152 }}>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, bottom: 0, width: 26, alignItems: 'center' }}>
        {day ? null : <Image source={STREET_PICTURES.glow} style={{ position: 'absolute', bottom: -26, width: 190, height: 52, tintColor: c.lamp, opacity: 0.55 }} fadeDuration={0} />}
        {day ? null : <Image source={STREET_PICTURES.glow} style={{ position: 'absolute', top: -48, width: 120, height: 120, tintColor: c.lamp, opacity: 0.5 }} fadeDuration={0} />}
        <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: c.lamp, ...(day ? { borderWidth: 1.5, borderColor: c.joint } : null) }} />
        <View style={{ width: 4, height: 128, backgroundColor: c.pole }} />
        <View style={{ position: 'absolute', bottom: 0, width: 12, height: 7, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: c.pole }} />
      </View>
      {animal ? (
        <>
          <View pointerEvents="none" style={{ position: 'absolute', left: 13, bottom: 101, width: 42, height: 3, borderRadius: 2, backgroundColor: c.pole }} />
          <View pointerEvents="none" style={{ position: 'absolute', left: 12, bottom: 94, width: 17, height: 2, borderRadius: 1, backgroundColor: c.pole, transform: [{ rotate: '-38deg' }] }} />
          {day ? <Sparrow clock={clock} /> : <Owl clock={clock} />}
        </>
      ) : null}
      {near && !day ? [0, 1].map((i) => <Moth key={i} no={i} clock={clock} color={c.star} />) : null}
    </View>
  );
});

/** Share of the house's width, points over the pavement. */
const FLIES = [[0.12, 34], [0.24, 58], [0.37, 26], [0.63, 66], [0.8, 40], [0.92, 62]] as const;
function Firefly({ clock, no, color }: { clock: Clock; no: number; color: string }) {
  const style = useAnimatedStyle(() => {
    const t = clock.value;
    return { opacity: Math.max(0, Math.sin(t * (1.1 + no * 0.13) + no * 1.9)) ** 1.5, transform: [{ translateX: 13 * Math.sin(t * 0.5 + no * 2) }, { translateY: 9 * Math.sin(t * 0.73 + no) }] };
  });
  return (
    <Animated.View style={[{ width: 18, height: 18, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Image source={STREET_PICTURES.glow} style={{ position: 'absolute', width: 18, height: 18, tintColor: color }} fadeDuration={0} />
      <View style={{ width: 3.5, height: 3.5, borderRadius: 2, backgroundColor: color }} />
    </Animated.View>
  );
}
function Butterfly({ clock, no, step, color }: { clock: Clock; no: number; step: number; color: string }) {
  const style = useAnimatedStyle(() => {
    const a = clock.value * 0.33 + no * 2.6;
    // flies a while, then rests on a flower with slow wings
    const rests = Math.sin(a * 1.7) > 0.82;
    const beat = Math.abs(Math.sin(clock.value * (rests ? 2 : 11) + no));
    return { transform: [{ translateX: step * 0.2 * Math.sin(a) }, { translateY: 16 * Math.sin(a * 2.3) + (rests ? 0 : 3 * Math.sin(clock.value * 6)) }, { rotate: `${20 * Math.cos(a)}deg` }, { scaleX: 0.25 + 0.75 * beat }] };
  });
  return <Animated.View style={style}><Image source={STREET_PICTURES.butterfly} style={{ width: 15, height: 15, tintColor: color }} fadeDuration={0} /></Animated.View>;
}

/** What flies in front of the house I stand at: butterflies by day, fireflies at night. */
export const StreetGarden = memo(function StreetGarden({ hour, clock, step }: { hour: SkyHour; clock: Clock; step: number }) {
  const c = useTheme().colors.street[hour];
  const at = (x: number, y: number, key: number, child: ReactNode) => <View key={key} style={{ position: 'absolute', left: x * step, bottom: y }}>{child}</View>;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, bottom: 0, width: step, height: 1 }}>
      {isDay(hour)
        ? c.flowers.map((color, i) => at(i ? 0.74 : 0.27, i ? step * 0.2 : step * 0.13, i, <Butterfly clock={clock} no={i} step={step} color={color} />))
        : FLIES.map(([x, y], i) => at(x, y, i, <Firefly clock={clock} no={i} color={c.firefly} />))}
    </View>
  );
});

function Puff({ clock, no, color }: { clock: Clock; no: number; color: string }) {
  const style = useAnimatedStyle(() => {
    const k = (clock.value / 5.2 + 0.4 + no / 4) % 1;
    return { opacity: Math.min(1, k * 6) * (1 - k) * 0.95, transform: [{ translateX: 26 * k * k + 3 * Math.sin(k * 7 + no) }, { translateY: -52 * k }, { scale: 0.32 + 0.95 * k }] };
  });
  return <Animated.View style={[{ position: 'absolute', left: -22, bottom: -20 }, style]}><Image source={STREET_PICTURES.glow} style={{ width: 44, height: 44, tintColor: color }} fadeDuration={0} /></Animated.View>;
}
/** Smoke over a chimney: by day it says that somebody is at home. */
export function Smoke({ clock, color }: { clock: Clock; color: string }) {
  return <>{[0, 1, 2, 3].map((i) => <Puff key={i} no={i} clock={clock} color={color} />)}</>;
}

/** The windows of the far town that go out and on again. */
export function TownWindows({ clock, children }: { clock: Clock; children: ReactNode }) {
  const style = useAnimatedStyle(() => {
    const s = clock.value % 16;
    return { opacity: s < 8 ? 1 : s < 8.4 ? 1 - (s - 8) / 0.4 : s < 14 ? 0 : s < 14.4 ? (s - 14) / 0.4 : 1 };
  });
  return <Animated.View style={[{ position: 'absolute', width: '100%', height: '100%' }, style]}>{children}</Animated.View>;
}
