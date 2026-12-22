import { memo, useRef, useState, type MutableRefObject } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

import type { HeldControls } from '../engine/input';

const createStyles = (t: Theme) => ({
  wrap: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, justifyContent: 'space-between' as const, gap: t.spacing.sm },
  cluster: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: t.spacing.sm },
  column: { alignItems: 'flex-end' as const, gap: t.spacing.sm },
  button: { alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.overlay, borderWidth: 2, borderColor: t.colors.border, gap: 1 },
  down: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
  nitro: { borderColor: t.colors.info },
  nitroDown: { backgroundColor: t.colors.info, borderColor: t.colors.info },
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

interface Props {
  held: MutableRefObject<HeldControls>;
}

/** Steering on the left thumb; Gas and Brake under the right thumb, Drift and Nitro above them. */
export const RacingControls = memo(function RacingControls({ held }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { width, height } = useWindowDimensions();
  // Sizes follow the shorter screen side so the pads fit small phones and leave the road visible in landscape.
  const k = Math.min(1, Math.max(0.72, (Math.min(width, height) - 40) / 340));
  const big = Math.round(82 * k);
  const mid = Math.round(66 * k);
  const set = (key: keyof HeldControls) => (down: boolean) => {
    held.current[key] = down;
  };
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <View style={styles.cluster}>
        <Pad icon="chevron-back" label={t('games.racing.controls.left')} size={big} onChange={set('left')} />
        <Pad icon="chevron-forward" label={t('games.racing.controls.right')} size={big} onChange={set('right')} />
      </View>
      <View style={styles.column}>
        <View style={styles.cluster}>
          <Pad icon="sync-outline" label={t('games.racing.controls.drift')} size={mid} onChange={set('drift')} />
          <Pad icon="flame-outline" label={t('games.racing.controls.nitro')} size={mid} onChange={set('nitro')} variant="nitro" />
        </View>
        <View style={styles.cluster}>
          <Pad icon="remove-circle-outline" label={t('games.racing.controls.brake')} size={mid} onChange={set('brake')} />
          <Pad icon="speedometer-outline" label={t('games.racing.controls.gas')} size={big} onChange={set('gas')} />
        </View>
      </View>
    </View>
  );
});
