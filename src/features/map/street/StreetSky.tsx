import { LinearGradient } from 'expo-linear-gradient';
import { memo } from 'react';
import { Image, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { useTheme } from '@/core/theme';

import { isDay, type SkyHour } from '../engine/sky';
import { STREET_PICTURES } from './pictures';

interface Props {
  hour: SkyHour;
  clock: SharedValue<number>;
  width: number;
  /** The free sky between the row of faces and the pavement: where it begins, and how high it is. */
  top: number;
  height: number;
}

/** Share of the width, points under the upper edge of the picture, size, and with which of three groups it twinkles. */
const STARS = [
  [8, 60, 2, 0], [22, 96, 3, 1], [37, 48, 2, 2], [47, 118, 2, 0], [58, 72, 3, 1], [71, 42, 2, 2], [79, 126, 2, 0], [90, 88, 3, 2], [14, 180, 2, 1], [33, 224, 3, 0], [64, 198, 2, 2], [93, 236, 2, 1],
  [5, 262, 2, 2], [26, 290, 2, 0], [51, 262, 2, 1], [72, 300, 2, 0], [43, 330, 3, 2], [86, 336, 2, 1],
] as const;
/** Picture, share of the free sky from above, width, points a second, where it begins (share of the way), how strong. */
const CLOUDS = [[0, 0.1, 168, 5.2, 0.2, 1], [1, 0.36, 118, 3.4, 0.72, 0.85], [2, 0.02, 140, 4.1, 0.94, 0.9], [1, 0.52, 86, 2.4, 0.42, 0.7]] as const;
const FLOCK = [[0, 0, 1], [18, 9, 0.9], [20, -11, 0.85], [38, 17, 0.8], [41, -20, 0.8], [60, 8, 0.7]] as const;
/** One flock in so many seconds, and how long it is on its way. */
const EVERY = 27;
const FLIGHT = 14;

function Cloud({ clock, width, spec, top, height, color, share }: Omit<Props, 'hour'> & { spec: (typeof CLOUDS)[number]; color?: string; share: number }) {
  const [picture, y, w, speed, from, strong] = spec;
  const way = width + w;
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: ((from * way + clock.value * speed) % way) - w }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: top + y * height, opacity: strong * share }, style]}>
      <Image source={STREET_PICTURES[`cloud_${picture}`]} style={{ width: w, height: w * (220 / 420), ...(color ? { tintColor: color } : null) }} fadeDuration={0} />
    </Animated.View>
  );
}

function Bird({ clock, spec, color, no }: { clock: SharedValue<number>; spec: (typeof FLOCK)[number]; color: string; no: number }) {
  const [x, y, size] = spec;
  const w = 17 * size;
  const wings = useAnimatedStyle(() => {
    // a few beats, then it glides
    const beat = clock.value * 5 + no * 1.7;
    const f = beat % 14 > 9 ? 1 : [0, 1, 2, 1][Math.floor(beat) % 4]!;
    return { transform: [{ translateX: -f * w }] };
  });
  return (
    <View style={{ position: 'absolute', left: -x, top: y + 24, width: w, height: w * 0.8, overflow: 'hidden' }}>
      <Animated.View style={wings}>
        <Image source={STREET_PICTURES.bird} style={{ width: w * 3, height: w * 0.8, tintColor: color }} fadeDuration={0} />
      </Animated.View>
    </View>
  );
}
function Flock({ clock, width, top, height, color }: Omit<Props, 'hour'> & { color: string }) {
  const style = useAnimatedStyle(() => {
    const k = ((clock.value + EVERY - 3) % EVERY) / FLIGHT;
    return { opacity: k > 1 ? 0 : 1, transform: [{ translateX: -20 + k * (width + 110) }, { translateY: -k * height * 0.22 + Math.sin(k * 9) * 5 }] };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: top + height * 0.24 }, style]}>
      {FLOCK.map((b, i) => <Bird key={i} no={i} spec={b} clock={clock} color={color} />)}
    </Animated.View>
  );
}

function Stars({ clock, group, color, strong }: { clock: SharedValue<number>; group: number; color: string; strong: number }) {
  const style = useAnimatedStyle(() => ({ opacity: strong * (0.62 + 0.38 * Math.sin(clock.value * (0.9 + group * 0.35) + group * 2.1)) }));
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }, style]}>
      {STARS.map(([x, y, s, g]) => (g === group ? <View key={x} style={{ position: 'absolute', left: `${x}%`, top: y, width: s, height: s, borderRadius: s, backgroundColor: color }} /> : null))}
    </Animated.View>
  );
}
/** A falling star: seldom, short, never at the same place twice in a row. */
function Falling({ clock, width, top, height, color }: Omit<Props, 'hour'> & { color: string }) {
  const style = useAnimatedStyle(() => {
    const n = Math.floor((clock.value + 14) / 19);
    const k = ((clock.value + 14) % 19) / 0.9;
    const x = ((n * 0.37) % 0.6) * width;
    return { opacity: k > 1 ? 0 : Math.sin(k * Math.PI), transform: [{ translateX: x + k * 130 }, { translateY: ((n * 0.29) % 0.25) * height + k * 62 }, { rotate: '25.5deg' }] };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top, width: 78, height: 2 }, style]}>
      <LinearGradient colors={['transparent', color]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1, borderRadius: 2 }} />
    </Animated.View>
  );
}

/** Where the sun or the moon stands: share of the width, share of the free sky from above. */
const PLACE: Record<SkyHour, readonly [number, number]> = { morning: [0.2, 0.3], noon: [0.82, 0.06], golden: [0.83, 0.3], dusk: [0.18, 0.2], night: [0.82, 0.08] };

/** The sky behind the street: sun, clouds and birds by day; the moon, stars and now and then a falling one at night. */
export const StreetSky = memo(function StreetSky({ hour, clock, width, top, height }: Props) {
  const { colors } = useTheme();
  const c = colors.street[hour];
  const day = isDay(hour);
  const [x, y] = PLACE[hour];
  const size = day ? 54 : 58;
  const halo = size * 4.4;
  const breath = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.05 * Math.sin(clock.value * 0.8) }] }));
  const all = { clock, width, top, height };
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: top + height, overflow: 'hidden' }}>
      {day ? null : [0, 1, 2].map((g) => <Stars key={g} group={g} clock={clock} color={c.star} strong={hour === 'dusk' ? 0.55 : 0.95} />)}
      {day ? null : <Falling {...all} color={c.star} />}
      <View style={{ position: 'absolute', left: width * x - halo / 2, top: top + height * y + size / 2 - halo / 2, width: halo, height: halo, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[{ position: 'absolute', width: halo, height: halo, opacity: day ? 0.85 : 0.42 }, breath]}>
          <Image source={STREET_PICTURES.glow} style={{ width: halo, height: halo, tintColor: c.halo }} fadeDuration={0} />
        </Animated.View>
        {day ? <LinearGradient colors={[c.orbTop, c.orb]} style={{ width: size, height: size, borderRadius: size / 2 }} /> : <Image source={STREET_PICTURES.moon} style={{ width: size, height: size }} fadeDuration={0} />}
      </View>
      {CLOUDS.slice(0, day ? 4 : 2).map((s, i) => <Cloud key={i} {...all} spec={s} color={day ? undefined : c.cloud} share={hour === 'noon' ? 1 : day ? 0.88 : 0.16} />)}
      {day ? <Flock {...all} color={c.bird} /> : null}
    </View>
  );
});
