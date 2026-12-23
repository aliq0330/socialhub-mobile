import { memo, useRef, useState, type MutableRefObject } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

import { useHudPart } from '../hud';
import { TURBO_COST } from '../engine/sim';

/** The buttons held right now; the game loop reads them every frame (a ref: holding a button must not re-render the screen). */
export interface HeldButtons {
  left: boolean;
  right: boolean;
}
export const NO_BUTTONS: HeldButtons = { left: false, right: false };
export type TapButton = 'jump' | 'turbo';

/** The side padding of the screen the controls sit in and the width the four buttons need together. */
export const SIDE_PADDING = 14;
const ROW_WIDTH = 2 * 82 + 68 + 88 + 3 * 8;

const createStyles = (t: Theme) => ({
  wrap: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, justifyContent: 'space-between' as const, gap: t.spacing.sm },
  cluster: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: t.spacing.sm },
  button: { alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.hudSoft, borderWidth: 1.5, borderColor: t.colors.hudLine, gap: 1 },
  down: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
  ready: { borderColor: t.colors.primary, borderWidth: 2.5 },
  label: { fontWeight: '800' as const, fontSize: 11, lineHeight: 14, paddingHorizontal: 6 },
});

interface ButtonProps {
  icon: IconName;
  label: string;
  size: number;
  /** Lit up: it can do something now. Off: it cannot. */
  ready?: boolean;
  off?: boolean;
  /** Held buttons stay pressed while the thumb is down; tap buttons fire once on touch-down. */
  onDown: () => void;
  onUp?: () => void;
}

/**
 * One touch button on the native gesture recogniser (never the responder system): the thumbs of both hands steer and jump at the same moment. It
 * reacts on touch-down (a game cannot wait for the finger to lift) and a thumb that slides off does not let go until it lifts.
 */
function PadButton({ icon, label, size, ready, off, onDown, onUp }: ButtonProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [down, setDown] = useState(false);
  const cb = useRef({ onDown, onUp });
  cb.current = { onDown, onUp };
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    shouldCancelWhenOutside: false,
    onBegin: () => {
      setDown(true);
      cb.current.onDown();
    },
    onFinalize: () => {
      setDown(false);
      cb.current.onUp?.();
    },
  });
  const ink = down ? colors.onPrimary : ready ? colors.primaryInk : colors.onHud;
  return (
    <GestureDetector gesture={pan}>
      <View
        style={[styles.button, ready && styles.ready, down && styles.down, { width: size, height: size, borderRadius: size / 2, opacity: off ? 0.45 : 1 }]}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !!off }}
      >
        <Icon name={icon} size={Math.round(size * 0.38)} color={ink} />
        <Text variant="caption" style={[styles.label, { color: ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{label}</Text>
      </View>
    </GestureDetector>
  );
}

interface Props {
  held: MutableRefObject<HeldButtons>;
  onTap: (button: TapButton) => void;
}

/** Steering under the left thumb; the jump (on the rail: the change of sides) and the turbo under the right one. */
export const SubwayControls = memo(function SubwayControls({ held, onTap }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { width } = useWindowDimensions();
  const { rail, turbo } = useHudPart((f) => ({ rail: f.rail, turbo: f.energy >= TURBO_COST }));
  const k = Math.min(1, Math.max(0.7, (width - 2 * SIDE_PADDING - 10) / ROW_WIDTH));
  const set = (key: keyof HeldButtons, on: boolean) => () => {
    held.current[key] = on;
  };
  const steer = Math.round(82 * k);
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <View style={styles.cluster}>
        <PadButton icon="chevron-left" label={t('games.solo.subway.controls.left')} size={steer} onDown={set('left', true)} onUp={set('left', false)} />
        <PadButton icon="chevron-right" label={t('games.solo.subway.controls.right')} size={steer} onDown={set('right', true)} onUp={set('right', false)} />
      </View>
      <View style={styles.cluster}>
        <PadButton icon="flash" label={t('games.solo.subway.controls.turbo')} size={Math.round(68 * k)} ready={turbo} off={!turbo} onDown={() => onTap('turbo')} />
        <PadButton icon={rail ? 'refresh' : 'arrow-up'} label={rail ? t('games.solo.subway.controls.flip') : t('games.solo.subway.controls.jump')} size={Math.round(88 * k)} onDown={() => onTap('jump')} />
      </View>
    </View>
  );
});
