import { memo, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

import type { HeldControls, Steering } from '../engine/input';
import { useTilt } from './useTilt';

const createStyles = (t: Theme) => ({
  wrap: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, justifyContent: 'space-between' as const, gap: t.spacing.sm },
  cluster: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: t.spacing.sm },
  column: { alignItems: 'flex-end' as const, gap: t.spacing.sm },
  button: { alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.overlay, borderWidth: 2, borderColor: t.colors.border, gap: 1 },
  down: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
  nitro: { borderColor: t.colors.info },
  nitroDown: { backgroundColor: t.colors.info, borderColor: t.colors.info },
  slide: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, paddingHorizontal: 10, backgroundColor: t.colors.overlay, borderWidth: 2, borderColor: t.colors.border },
  knob: { position: 'absolute' as const, top: 5, backgroundColor: t.colors.primary, borderWidth: 3, borderColor: t.colors.onAccent },
  label: { fontWeight: '800' as const },
});

interface PadProps {
  icon: IconName;
  label: string;
  size: number;
  onChange: (down: boolean) => void;
  variant?: 'default' | 'nitro';
}

/**
 * One hold-button on the native gesture recogniser (RULES.md C.7): a thumb on Gas and a thumb on Left work at the same time,
 * the button reacts on touch-down and stays pressed until the finger lifts (sliding off does not let go).
 */
function Pad({ icon, label, size, onChange, variant = 'default' }: PadProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [down, setDown] = useState(false);
  const cb = useRef(onChange);
  cb.current = onChange;
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    shouldCancelWhenOutside: false,
    onBegin: () => {
      setDown(true);
      cb.current(true);
    },
    onFinalize: () => {
      setDown(false);
      cb.current(false);
    },
  });
  const compact = size < 64;
  return (
    <GestureDetector gesture={pan}>
      <View
        style={[styles.button, variant === 'nitro' && styles.nitro, down && (variant === 'nitro' ? styles.nitroDown : styles.down), { width: size, height: size, borderRadius: size / 2 }]}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <Icon name={icon} size={compact ? 22 : 28} color={down ? colors.onPrimary : colors.onAccent} />
        <Text variant="caption" style={[styles.label, { color: down ? colors.onPrimary : colors.onAccent }]} numberOfLines={1} adjustsFontSizeToFit>
          {label}
        </Text>
      </View>
    </GestureDetector>
  );
}

/** A wheel under the thumb: it follows the finger from wherever it came down, and springs back when it is lifted. */
function Slide({ held, width, height, label }: { held: MutableRefObject<HeldControls>; width: number; height: number; label: string }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [at, setAt] = useState<number | null>(null);
  const reach = width * 0.36;
  const turn = (x: number | null) => {
    const v = x === null ? null : Math.max(-1, Math.min(1, x / reach));
    held.current.wheel = v;
    setAt(v);
  };
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    shouldCancelWhenOutside: false,
    onBegin: () => turn(0),
    onUpdate: (e) => turn(e.translationX),
    onFinalize: () => turn(null),
  });
  const knob = height - 14;
  return (
    <GestureDetector gesture={pan}>
      <View style={[styles.slide, { width, height, borderRadius: height / 2 }, at !== null && { borderColor: colors.primary }]} accessibilityRole="adjustable" accessibilityLabel={label}>
        <Icon name="chevron-back" size={22} color={colors.onAccent} />
        <Icon name="chevron-forward" size={22} color={colors.onAccent} />
        <View style={[styles.knob, { width: knob, height: knob, borderRadius: knob / 2, left: width / 2 - knob / 2 - 2, transform: [{ translateX: (at ?? 0) * (width / 2 - knob / 2 - 6) }] }]} pointerEvents="none" />
      </View>
    </GestureDetector>
  );
}

interface Props {
  held: MutableRefObject<HeldControls>;
  steering?: Steering;
  autoGas?: boolean;
  /** The phone cannot feel how it is held: the buttons steer. */
  onNoTilt?: () => void;
}

/** Steering on the left thumb; Gas and Brake under the right thumb, Drift and Nitro above them. Turning the phone frees the left thumb for the brake. */
export const RacingControls = memo(function RacingControls({ held, steering = 'buttons', autoGas = false, onNoTilt }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { width, height } = useWindowDimensions();
  // Sizes follow the shorter screen side so the pads fit small phones and leave the road visible in landscape.
  const k = Math.min(1, Math.max(0.72, (Math.min(width, height) - 40) / 340));
  const big = Math.round(82 * k);
  const mid = Math.round(66 * k);
  const tilt = steering === 'tilt';
  useTilt(held, tilt, () => onNoTilt?.());
  useEffect(() => {
    if (!autoGas) return;
    const own = held.current;
    own.gas = true;
    return () => { own.gas = false; };
  }, [autoGas, held]);
  const set = (key: Exclude<keyof HeldControls, 'wheel'>) => (down: boolean) => {
    held.current[key] = down;
  };
  const brake = (size: number) => (
    <Pad icon="remove-circle-outline" label={t('games.racing.controls.brake')} size={size} onChange={(down) => { held.current.brake = down; if (autoGas) held.current.gas = !down; }} />
  );
  const nitro = (size: number) => <Pad icon="flame-outline" label={t('games.racing.controls.nitro')} size={size} onChange={set('nitro')} variant="nitro" />;
  const drift = <Pad icon="sync-outline" label={t('games.racing.controls.drift')} size={mid} onChange={set('drift')} />;
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <View style={styles.cluster} pointerEvents="box-none">
        {tilt ? brake(big) : steering === 'slide' ? <Slide held={held} width={Math.round(178 * k)} height={big} label={t('games.racing.controls.wheel')} /> : (
          <>
            <Pad icon="chevron-back" label={t('games.racing.controls.left')} size={big} onChange={set('left')} />
            <Pad icon="chevron-forward" label={t('games.racing.controls.right')} size={big} onChange={set('right')} />
          </>
        )}
      </View>
      {autoGas && width > height ? (
        <View style={styles.cluster} pointerEvents="box-none">
          {tilt ? null : brake(mid)}
          {drift}
          {nitro(big)}
        </View>
      ) : (
        <View style={styles.column} pointerEvents="box-none">
          <View style={styles.cluster}>
            {drift}
            {autoGas ? null : nitro(mid)}
          </View>
          <View style={styles.cluster}>
            {tilt ? null : brake(mid)}
            {autoGas ? nitro(big) : <Pad icon="speedometer-outline" label={t('games.racing.controls.gas')} size={big} onChange={set('gas')} />}
          </View>
        </View>
      )}
    </View>
  );
});
