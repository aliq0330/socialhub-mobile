import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Image, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import * as THREE from 'three';

import { assertWebGL2, withWebGL2Context } from '@/core/gl';
import { displayText, useStyles, useTheme, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';

import { useNightfallSettings } from '../client/settingsStore.ts';
import { INDUSTRIAL_DISTRICT } from '../engine/map.ts';
import { filesPending } from '../render/loader.ts';
import { createHero } from '../render/hero.ts';

/**
 * The opening of the NIGHTFALL menu: a still of the street appears at once and drifts slowly; when the live 3D scene is ready it takes
 * over without a jump. On the low graphics settings the still stays (no 3D in the menu), so weak phones keep a smooth menu.
 */
const createStyles = (t: Theme) => ({
  root: { height: 340, borderRadius: t.radius.xl, overflow: 'hidden' as const, backgroundColor: t.colors.photoStage, justifyContent: 'flex-end' as const },
  fill: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, width: '100%' as const, height: '100%' as const },
  shade: { position: 'absolute' as const, left: 0, right: 0, bottom: 0 },
  text: { padding: 20, gap: 4 },
  title: { color: t.colors.onPhoto, fontSize: 36, lineHeight: 42, ...displayText(t), letterSpacing: 4 },
  sub: { color: t.colors.onPhoto, opacity: 0.88, fontSize: 13, lineHeight: 19 },
});

const STILL = require('../../../../../../assets/nightfall/hero.jpg') as number;
/** The menu needs no more than 30 pictures a second; the phone stays cool before the match. */
const FRAME_MS = 1000 / 30;

export function MenuHero({ title, subtitle }: { title: string; subtitle: string }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const effects = useNightfallSettings((s) => s.settings.graphics.effects);
  const drift = useRef(new Animated.Value(0)).current;
  const still = useRef(new Animated.Value(1)).current;
  const words = useRef(new Animated.Value(0)).current;
  const [live, setLive] = useState(false);
  const focused = useIsFocused();
  const running = useRef(true);
  running.current = focused;
  const stop = useRef<(() => void) | null>(null);

  useEffect(() => {
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, { toValue: 1, duration: 16000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(drift, { toValue: 0, duration: 16000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    a.start();
    Animated.timing(words, { toValue: 1, duration: 900, delay: 150, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    // The page opens first; the heavy scene starts after it.
    const later = setTimeout(() => setLive(true), 700);
    return () => {
      a.stop();
      clearTimeout(later);
    };
  }, [drift, words]);
  useEffect(() => () => stop.current?.(), []);

  const onContextCreate = useCallback(
    (gl: ExpoWebGLRenderingContext) => {
      let alive = true;
      let raf = 0;
      let active = true;
      let shown = 0;
      const sub = AppState.addEventListener('change', (s) => {
        active = s === 'active';
      });
      try {
        const canvas = ((gl as unknown as { canvas?: HTMLCanvasElement }).canvas ?? {
          width: gl.drawingBufferWidth,
          height: gl.drawingBufferHeight,
          style: {},
          addEventListener: () => {},
          removeEventListener: () => {},
          clientHeight: gl.drawingBufferHeight,
        }) as HTMLCanvasElement;
        assertWebGL2(gl);
        const renderer = withWebGL2Context(gl, () => new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: false }));
        renderer.setPixelRatio(1);
        let w = gl.drawingBufferWidth;
        let h = gl.drawingBufferHeight;
        const hero = createHero(renderer, w, h, INDUSTRIAL_DISTRICT, useNightfallSettings.getState().settings.graphics);
        let last = 0;
        const frame = (now: number) => {
          if (!alive) return;
          raf = requestAnimationFrame(frame);
          if (!active || !running.current || (last && now - last < FRAME_MS - 3)) return;
          const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 30;
          last = now;
          if (gl.drawingBufferWidth !== w || gl.drawingBufferHeight !== h) {
            w = gl.drawingBufferWidth;
            h = gl.drawingBufferHeight;
            if (w > 1 && h > 1) hero.resize(w, h);
          }
          hero.render(dt);
          gl.endFrameEXP();
          // A few frames with everything loaded, then the still fades away.
          if (filesPending() === 0 && ++shown === 8) Animated.timing(still, { toValue: 0, duration: 1100, useNativeDriver: true }).start();
        };
        raf = requestAnimationFrame(frame);
        stop.current = () => {
          alive = false;
          sub.remove();
          cancelAnimationFrame(raf);
          hero.dispose();
        };
      } catch {
        // No 3D here: the still picture stays.
        alive = false;
        sub.remove();
        cancelAnimationFrame(raf);
      }
    },
    [still],
  );

  return (
    <View style={styles.root}>
      {live && effects ? <GLView style={styles.fill} onContextCreate={onContextCreate} pointerEvents="none" msaaSamples={2} /> : null}
      <Animated.View style={[styles.fill, { opacity: still }]} pointerEvents="none">
        <Animated.View
          style={[StyleSheet.absoluteFill, { transform: [{ scale: drift.interpolate({ inputRange: [0, 1], outputRange: [1.04, 1.16] }) }, { translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [-6, 10] }) }] }]}
        >
          <Image source={STILL} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors />
        </Animated.View>
      </Animated.View>
      <Svg style={styles.shade} width="100%" height={150} pointerEvents="none">
        <Defs>
          <LinearGradient id="nfShade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.photoStage} stopOpacity={0} />
            <Stop offset="1" stopColor={colors.photoStage} stopOpacity={0.88} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="150" fill="url(#nfShade)" />
      </Svg>
      <Animated.View style={[styles.text, { opacity: words, transform: [{ translateY: words.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.title}>
          {title}
        </Text>
        <Text variant="body" style={styles.sub}>
          {subtitle}
        </Text>
      </Animated.View>
    </View>
  );
}
