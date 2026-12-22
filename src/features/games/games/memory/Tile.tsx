import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useStyles, useTheme, type Theme } from '@/core/theme';

import type { BackGlaze } from './skins';
import { GLAZE, TILE_BACK, motifOf, type Paint } from './tiles';

const FLIP_MS = 260;

const createStyles = (t: Theme) => ({
  slot: { alignItems: 'center' as const, justifyContent: 'center' as const },
  tile: { overflow: 'hidden' as const, borderRadius: 5 },
  face: { backgroundColor: t.colors.surface, borderWidth: 2.5, borderColor: t.colors.primary, borderRadius: 5, alignItems: 'center' as const, justifyContent: 'center' as const },
  pressed: { opacity: 0.8 },
});

function Painted({ parts, size, glaze = GLAZE }: { parts: readonly Paint[]; size: number; glaze?: Readonly<Partial<Record<Paint['c'], string>>> }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityElementsHidden importantForAccessibility="no">
      {parts.map((p, i) =>
        p.w ? <Path key={i} d={p.d} fill="none" stroke={glaze[p.c]} strokeWidth={p.w} strokeLinecap="round" strokeLinejoin="round" /> : <Path key={i} d={p.d} fill={glaze[p.c]} />,
      )}
    </Svg>
  );
}

interface TileProps {
  /** Number the server sent for this card; null while it is face down (the phone does not know it). */
  symbol: number | null;
  size: number;
  /** Frame colour of a found tile: the player who found it. */
  owner: string | null;
  disabled: boolean;
  label: string;
  /** Colours of the back (store). */
  back: BackGlaze;
  onPress: () => void;
}

/** One glazed tile. It narrows to its edge and opens on the other side; with Reduce Motion it just changes. */
export function Tile({ symbol, size, owner, disabled, label, back, onPress }: TileProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(symbol);
  const [edge] = useState(() => new Animated.Value(1));
  const first = useRef(true);

  useEffect(() => {
    if (first.current || reduce) {
      first.current = false;
      setShown(symbol);
      edge.setValue(1);
      return undefined;
    }
    const half = (toValue: number, easing: (v: number) => number) => Animated.timing(edge, { toValue, duration: FLIP_MS / 2, easing, useNativeDriver: true });
    const close = half(0.04, Easing.in(Easing.quad));
    const open = half(1, Easing.out(Easing.quad));
    close.start(({ finished }) => {
      if (!finished) return;
      setShown(symbol);
      open.start();
    });
    return () => {
      close.stop();
      open.stop();
      setShown(symbol);
      edge.setValue(1);
    };
  }, [symbol, reduce, edge]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.slot, { width: size, height: size }, pressed ? styles.pressed : null]}
    >
      <Animated.View style={{ transform: [{ scaleX: edge }] }}>
        {shown === null ? (
          <View style={styles.tile}><Painted parts={TILE_BACK} size={size} glaze={back} /></View>
        ) : (
          <View style={[styles.face, { width: size, height: size }, owner ? { borderColor: owner, borderWidth: 4, backgroundColor: colors.surfaceSecondary } : null]}>
            <Painted parts={motifOf(shown).parts} size={Math.round(size * 0.74)} />
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
}
