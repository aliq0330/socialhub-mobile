import { memo, useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { CARD_RATIO, CardBack, CardFace, type BackStyle, type CardStyle } from './CardFace';

export interface Spot { /** Middle of the card. */ x: number; y: number; rot?: number; scale?: number; opacity?: number }

/** One card on the table. The same `key` with another spot makes it travel there. */
export interface Sprite extends Spot {
  key: string;
  /** -1 = face down. */
  card: number;
  z: number;
  /** Where it comes from when it appears; without it, it is simply there. */
  from?: Spot;
  /** Turned over on its way in. */
  flip?: boolean;
  delay?: number;
  label?: string;
  /** Present = the card can be tapped or thrown. */
  live?: boolean;
  /** Cannot be played now. */
  dim?: boolean;
}

/** A game with its own pack draws the faces and backs itself (a stable function: cards are only drawn again when it changes). */
export interface Pack { face(card: number, width: number): ReactNode; back(width: number): ReactNode }

interface Props extends Sprite { pack?: Pack; width: number; ms: number; style: CardStyle; four: boolean; back: BackStyle; onPlay(card: number, thrown: boolean): void; id: string }

const One = memo(function One({ x, y, rot = 0, scale = 1, opacity = 1, card, z, from, flip, delay = 0, label, live, dim, width, ms, style, four, back, pack, onPlay }: Props) {
  const px = useSharedValue(from?.x ?? x);
  const py = useSharedValue(from?.y ?? y);
  const pr = useSharedValue(from?.rot ?? rot);
  const ps = useSharedValue(from?.scale ?? scale);
  const po = useSharedValue(from?.opacity ?? opacity);
  const turn = useSharedValue(flip && from ? 0 : 1);
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);
  const held = useSharedValue(0);
  useEffect(() => {
    const how = { duration: ms, easing: Easing.out(Easing.cubic) };
    const go = (v: number) => (delay > 0 ? withDelay(delay, withTiming(v, how)) : withTiming(v, how));
    px.value = go(x); py.value = go(y); pr.value = go(rot); ps.value = go(scale);
    po.value = opacity === 0 ? withDelay(delay + ms * 0.7, withTiming(0, { duration: Math.max(1, ms * 0.3) })) : withTiming(opacity, { duration: 60 });
    turn.value = go(1);
    dx.value = withTiming(0, how);
    dy.value = withTiming(0, how);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- shared values are stable; speed changes do not restart a move
  }, [x, y, rot, scale, opacity]);

  const call = useRef({ onPlay, card });
  call.current = { onPlay, card };
  const pan = usePanGesture({
    runOnJS: true,
    enabled: live === true,
    minDistance: 10,
    onActivate: () => { held.value = withTiming(1, { duration: 90 }); },
    onUpdate: (e) => { dx.value = e.translationX; dy.value = e.translationY; },
    onDeactivate: (e) => {
      // Thrown towards the table: played. Otherwise it goes back to the hand.
      if (e.translationY < -width * 0.6 || e.velocityY < -700) call.current.onPlay(call.current.card, true);
      dx.value = withTiming(0, { duration: 180 });
      dy.value = withTiming(0, { duration: 180 });
    },
    onFinalize: () => { held.value = withTiming(0, { duration: 120 }); },
  });
  const tap = useTapGesture({ runOnJS: true, enabled: live === true, onActivate: () => call.current.onPlay(call.current.card, false) });
  const gesture = useExclusiveGestures(pan, tap);
  const h = width * CARD_RATIO;
  const box = useAnimatedStyle(() => ({
    opacity: po.value,
    transform: [
      { translateX: px.value + dx.value - width / 2 }, { translateY: py.value + dy.value - h / 2 }, { rotate: `${pr.value}deg` },
      { scale: ps.value * (1 + held.value * 0.12) }, { scaleX: Math.max(0.02, Math.abs(Math.cos(Math.PI * turn.value))) },
    ],
  }));
  const front = useAnimatedStyle(() => ({ opacity: turn.value >= 0.5 ? 1 : 0 }));
  const behind = useAnimatedStyle(() => ({ opacity: turn.value >= 0.5 ? 0 : 1 }));
  const body = (
    <Animated.View
      style={[styles.card, { width, height: h, zIndex: z, borderRadius: width * 0.085 }, box]} pointerEvents={live ? 'auto' : 'none'}
      accessible={label !== undefined} accessibilityRole={live ? 'button' : undefined} accessibilityLabel={label} accessibilityState={live ? { disabled: dim === true } : undefined}
      onAccessibilityTap={live ? () => onPlay(card, true) : undefined}
    >
      {card < 0 ? (pack ? pack.back(width) : <CardBack width={width} back={back} />) : (
        <>
          <Animated.View style={front}>{pack ? pack.face(card, width) : <CardFace card={card} width={width} style={style} four={four} />}</Animated.View>
          {flip ? <Animated.View style={[StyleSheet.absoluteFill, behind]}>{pack ? pack.back(width) : <CardBack width={width} back={back} />}</Animated.View> : null}
        </>
      )}
      {dim ? <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(8,10,18,0.5)', borderRadius: width * 0.085 }]} pointerEvents="none" /> : null}
    </Animated.View>
  );
  return live ? <GestureDetector gesture={gesture}>{body}</GestureDetector> : body;
}, (a, b) => (Object.keys(b) as (keyof Props)[]).every((k) => k === 'from' || a[k] === b[k]));

const styles = StyleSheet.create({
  card: { position: 'absolute', left: 0, top: 0, shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 5, shadowOffset: { width: 0, height: 3 } },
});

/** Every card on the table in one layer, so a card keeps being the same card from the hand to the pile to the winner. */
export function CardLayer({ sprites, width, ms, style = 'classic', four = false, back = 'royal', pack, onPlay }: { sprites: readonly Sprite[]; width: number; ms: number; style?: CardStyle; four?: boolean; back?: BackStyle; pack?: Pack; onPlay(card: number, thrown: boolean): void }) {
  const play = useRef(onPlay);
  play.current = onPlay;
  const stable = useRef((card: number, thrown: boolean) => play.current(card, thrown)).current;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {sprites.map(({ key, ...s }) => <One key={key} id={key} {...s} width={width} ms={ms} style={style} four={four} back={back} pack={pack} onPlay={stable} />)}
    </View>
  );
}
