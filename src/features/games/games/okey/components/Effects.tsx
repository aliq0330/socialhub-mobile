import { memo, useEffect, useMemo, useState } from 'react';
import { Animated as Plain, Easing as PlainEasing, Image, StyleSheet, Text as RNText, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { FONT_EXTRABOLD } from '@/core/theme';

import { sparkles } from '../../../kit/fine';
import type { Rect } from '../client/tableLayout.ts';
import type { Okey, TileId } from '../engine/tiles.ts';
import { isWild, printedFace } from '../engine/tiles.ts';
import { SIGN } from './art.ts';
import { Paw } from './OkeyIcon.tsx';
import { LaidTile, OkeyTile, TileBack, type TileBox } from './OkeyTile.tsx';
import { useOkeyTheme } from './skin.ts';

/** What moves for joy or anger on the table (docs/OKEY-TABLE.md): the flame over finished groups, a wrong throw on fire, a hand flying to the cloth. Everything ignores touches. */
const OUT = require('../../../../../../assets/okey/flame-out.webp') as number;
const IN = require('../../../../../../assets/okey/flame-in.webp') as number;
const PICTURES = 24;
const LOOP_MS = 1500;
const HIGH = 20;

/**
 * One strip of fire, `w` wide; `loop` runs 0 to 1, one for all strips. It burns for a whole match, so it runs on the phone's own animation driver:
 * Reanimated would lay a new tree of the page for every picture (docs/OKEY-TABLE.md §8).
 */
function Strip({ w, loop, from, colors }: { w: number; loop: Plain.Value; from: number; colors: readonly [string, string] }) {
  const style = useMemo(() => {
    // steps, not a slide: each picture stands still until the next one
    const steps = Array.from({ length: PICTURES }, (_, i) => ({ a: i / PICTURES, b: (i + 0.999) / PICTURES, y: -((i + from) % PICTURES) * HIGH }));
    return { transform: [{ translateY: loop.interpolate({ inputRange: steps.flatMap((s) => [s.a, s.b]), outputRange: steps.flatMap((s) => [s.y, s.y]), extrapolate: 'clamp' }) }] };
  }, [loop, from]);
  const whole = { width: w, height: HIGH * PICTURES };
  return (
    <View style={{ width: w, height: HIGH, overflow: 'hidden' }}>
      <Plain.View style={[whole, style]}>
        <Image source={OUT} tintColor={colors[0]} style={[StyleSheet.absoluteFill, whole]} resizeMode="stretch" fadeDuration={0} />
        <Image source={IN} tintColor={colors[1]} style={[StyleSheet.absoluteFill, whole, { opacity: 0.85 }]} resizeMode="stretch" fadeDuration={0} />
      </Plain.View>
    </View>
  );
}
function useFlameLoop(): Plain.Value {
  const [loop] = useState(() => new Plain.Value(0));
  useEffect(() => {
    const run = Plain.loop(Plain.timing(loop, { toValue: 1, duration: LOOP_MS, easing: PlainEasing.linear, useNativeDriver: true }));
    run.start();
    return () => run.stop();
  }, [loop]);
  return loop;
}
/** The shaking of a burning tile, for two seconds only. */
function useFlameClock(): SharedValue<number> {
  const clock = useSharedValue(0);
  useEffect(() => {
    clock.value = withRepeat(withTiming(PICTURES, { duration: LOOP_MS, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(clock);
  }, [clock]);
  return clock;
}
/** A very light flame along the upper edge of every finished group on my rack. */
function FlamesBase({ tops }: { tops: readonly { x: number; y: number; w: number; tiles: number }[] }) {
  const { fx } = useOkeyTheme();
  const loop = useFlameLoop();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {tops.map((t, k) => {
        const parts = Math.ceil(t.tiles / 5);
        return <View key={`${t.x}:${t.y}`} style={{ position: 'absolute', left: t.x, top: t.y - HIGH + 2, flexDirection: 'row', opacity: 0.8 }}>{Array.from({ length: parts }, (_, i) => <Strip key={i} w={t.w / parts} loop={loop} from={(k * 7 + i * 11) % PICTURES} colors={fx.flame} />)}</View>;
      })}
    </View>
  );
}
export const Flames = memo(FlamesBase);

const text = (size: number, color: string) => ({ fontFamily: FONT_EXTRABOLD, fontSize: size, lineHeight: Math.round(size * 1.3), color, textAlign: 'center' as const, textShadowColor: SIGN.shout, textShadowRadius: 5, textShadowOffset: { width: 0, height: 1 } });

/** How long a wrong throw burns, ms. */
export const FIRE_MS = 2500;
/** The tile burns where it lies; what it cost stands beside it, towards the middle (`left`: the tile lies on the left side), so that no name is covered. */
export function Fire({ rect, points, left }: { rect: Rect; points: string; left: boolean }) {
  const clock = useFlameClock();
  const loop = useFlameLoop();
  const u = useSharedValue(0);
  useEffect(() => { u.value = withSequence(withTiming(1, { duration: 320, easing: Easing.out(Easing.back(2)) }), withDelay(FIRE_MS - 820, withTiming(0, { duration: 420 }))); }, [u]);
  const all = useAnimatedStyle(() => ({ opacity: Math.min(1, u.value * 1.4) }));
  const face = useAnimatedStyle(() => { const k = Math.sin((clock.value / PICTURES) * Math.PI * 4); return { transform: [{ scale: Math.max(0.01, u.value) * (1 + 0.04 * k) }, { rotate: `${k * 3}deg` }] }; });
  const wide = 48;
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, all]}>
      <View style={[styles.fire, { left: left ? rect.x + rect.w + 6 : rect.x - wide - 6, top: rect.y + rect.h / 2 - 31, width: wide }]}>
      <Animated.View style={face}>
        <Svg width={40} height={40} viewBox="-1 -4 26 29">
          <Path d="M12 -3C13 1 17 3.5 18.5 6.5L21.5 3C23.5 8 24 11 23 15.5C21.8 20.5 17 23.5 12 23.5S2.2 20.5 1 15.5C0 11 .5 8 2.5 3L5.5 6.5C7 4 10 1 12 -3z" fill={SIGN.fire[1]} stroke={SIGN.fire[2]} strokeWidth={1.6} />
          <Path d="M12 7C15 11 18 12.5 17.5 16.5C17 20 14.5 21.5 12 21.5S7 20 6.5 16.5C6 12.5 9 11 12 7z" fill={SIGN.fireIn} />
          <Path d="M7.8 12.9 10.2 13.8M16.2 12.9 13.8 13.8M10.6 18.9q1.4-1.3 2.8 0M9.3 15.3v.1M14.7 15.3v.1" stroke={SIGN.fireInk} strokeWidth={1.5} strokeLinecap="round" fill="none" />
        </Svg>
      </Animated.View>
      <RNText allowFontScaling={false} numberOfLines={1} style={[text(15, SIGN.fire[0]), styles.cost]}>{points}</RNText>
      </View>
      <View style={[styles.low, { left: rect.x - 6, top: rect.y, width: rect.w + 12, height: rect.h }]}><Strip w={rect.w + 12} loop={loop} from={0} colors={[SIGN.fire[2], SIGN.fire[0]]} /></View>
    </Animated.View>
  );
}

function Spark({ u, turn, far, color, size }: { u: SharedValue<number>; turn: number; far: number; color: string; size: number }) {
  const style = useAnimatedStyle(() => { const k = 1 - (1 - u.value) ** 3; return { opacity: u.value <= 0 || u.value >= 1 ? 0 : (1 - u.value) ** 0.8, transform: [{ translateX: Math.cos(turn) * far * k }, { translateY: Math.sin(turn) * far * 0.75 * k + u.value * u.value * 14 }, { rotate: `${turn + 1.57}rad` }] }; });
  return <Animated.View style={[styles.spark, style]}><Paw size={size} color={color} /></Animated.View>;
}
/** A handful of paws thrown from one point after `delay`. */
function Burst({ x, y, far, count, delay }: { x: number; y: number; far: number; count: number; delay: number }) {
  const { fx } = useOkeyTheme();
  const u = useSharedValue(0);
  useEffect(() => { u.value = withDelay(delay, withTiming(1, { duration: 850, easing: Easing.linear })); }, [u, delay]);
  const n = sparkles(count);
  return <View style={{ position: 'absolute', left: x, top: y }}>{Array.from({ length: n }, (_, i) => <Spark key={i} u={u} turn={(i / n) * 6.283 + (i * 0.37) % 0.6} far={far * (0.6 + ((i * 7) % 5) / 10)} color={i % 3 === 0 ? fx.spark : fx.paws[i % 2 as 0 | 1]} size={10 + (i % 3) * 2} />)}</View>;
}

/** A tile on its way from my rack (or from a player's bar) to its place on the cloth. */
export interface Flight { id: TileId; from: { x: number; y: number }; to: Rect; delay: number }
export interface FlownMeld { rect: Rect; delay: number }
export const FLY_MS = 480;

function FlyingTile({ f, okey, box }: { f: Flight; okey: Okey; box: TileBox }) {
  const u = useSharedValue(0);
  useEffect(() => { u.value = withDelay(f.delay, withTiming(1, { duration: FLY_MS, easing: Easing.inOut(Easing.cubic) })); }, [u, f.delay]);
  const end = f.to.w / box.w;
  const dx = f.to.x + f.to.w / 2 - box.w / 2; const dy = f.to.y + f.to.h / 2 - box.h / 2;
  const fly = useAnimatedStyle(() => { const s = Math.sin(u.value * Math.PI); return { opacity: u.value >= 1 ? 0 : 1, transform: [{ translateX: f.from.x + (dx - f.from.x) * u.value }, { translateY: f.from.y + (dy - f.from.y) * u.value - s * 46 }, { rotate: `${-s * 9}deg` }, { scale: (1 + (end - 1) * u.value) * (1 + 0.15 * s) }] }; });
  const there = useAnimatedStyle(() => ({ opacity: u.value >= 1 ? 1 : 0 }));
  return (
    <>
      <Animated.View style={[{ position: 'absolute', left: f.to.x, top: f.to.y }, there]}><LaidTile face={printedFace(f.id)} okey={isWild(f.id, okey)} w={f.to.w - 0.8} h={f.to.h - 1.6} /></Animated.View>
      <Animated.View style={[styles.flying, fly]}>{isWild(f.id, okey) ? <TileBack box={box} gold /> : <OkeyTile id={f.id} okey={okey} box={box} />}</Animated.View>
    </>
  );
}
function Landed({ m }: { m: FlownMeld }) {
  const { fx } = useOkeyTheme();
  const u = useSharedValue(0);
  useEffect(() => { u.value = withDelay(m.delay, withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) })); }, [u, m.delay]);
  const ring = useAnimatedStyle(() => { const d = u.value * 12; return { opacity: u.value <= 0 || u.value >= 1 ? 0 : 1 - u.value, left: m.rect.x - d, top: m.rect.y - d, width: m.rect.w + d * 2, height: m.rect.h + d * 2, borderRadius: 5 + d * 0.6 }; });
  return <><Animated.View style={[styles.ring, { borderColor: fx.glow }, ring]} /><Burst x={m.rect.x + m.rect.w / 2} y={m.rect.y + m.rect.h / 2} far={m.rect.w * 0.8} count={8} delay={m.delay} /></>;
}
/** An opening: the tiles go to the cloth group after group, every group shines when it is complete. */
export function Opening({ flights, melds, okey, box }: { flights: readonly Flight[]; melds: readonly FlownMeld[]; okey: Okey; box: TileBox }) {
  return <View style={StyleSheet.absoluteFill} pointerEvents="none">{flights.map((f) => <FlyingTile key={f.id} f={f} okey={okey} box={box} />)}{melds.map((m) => <Landed key={`${m.rect.x}:${m.rect.y}`} m={m} />)}</View>;
}

export const SHOUT_MS = 1900;
/** "Açtın!" and the number, in the middle of the cloth. */
export function Shout({ rect, title, points }: { rect: Rect; title: string; points: string }) {
  const a = useOkeyTheme();
  const u = useSharedValue(0);
  useEffect(() => { u.value = withSequence(withTiming(1, { duration: 340, easing: Easing.out(Easing.back(2.2)) }), withDelay(SHOUT_MS - 740, withTiming(0, { duration: 400 }))); }, [u]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, u.value), transform: [{ scale: 0.6 + 0.4 * u.value }] }));
  const x = rect.x + rect.w / 2; const y = rect.y + rect.h / 2;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible accessibilityLiveRegion="polite" accessibilityLabel={`${title} ${points}`}>
      <Burst x={x} y={y} far={130} count={18} delay={60} />
      <Animated.View style={[{ position: 'absolute', left: x - 130, width: 260, top: y - 44 }, style]}>
        <RNText allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={text(30, a.fx.paws[0])}>{title}</RNText>
        <RNText allowFontScaling={false} numberOfLines={1} style={text(25, SIGN.pointsText)}>{points}</RNText>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fire: { position: 'absolute', alignItems: 'center' },
  cost: { marginTop: -3, alignSelf: 'stretch', textAlign: 'center' },
  low: { position: 'absolute', justifyContent: 'flex-end' },
  spark: { position: 'absolute', left: -6, top: -6 },
  ring: { position: 'absolute', borderWidth: 2 },
  flying: { position: 'absolute', left: 0, top: 0 },
});
