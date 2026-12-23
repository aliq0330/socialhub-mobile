import { memo, useRef, useState, type MutableRefObject } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

/** The buttons held right now; the game loop reads them every frame (a ref: holding a button must not re-render the screen). */
export interface HeldButtons {
  left: boolean;
  right: boolean;
  boost: boolean;
  brake: boolean;
}
export const NO_BUTTONS: HeldButtons = { left: false, right: false, boost: false, brake: false };

/** The side padding of the screen the controls sit in (see `SubwayGameScreen`) and the width the four big buttons need together. */
const SIDE_PADDING = 12;
const ROW_WIDTH = 2 * 80 + 70 + 80 + 3 * 8;

const createStyles = (t: Theme) => ({
  wrap: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, justifyContent: 'space-between' as const, gap: t.spacing.sm },
  cluster: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: t.spacing.sm },
  column: { alignItems: 'flex-end' as const, gap: t.spacing.sm },
  small: { flexDirection: 'row' as const, gap: t.spacing.sm },
  button: { alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.overlay, borderWidth: 2, borderColor: t.colors.primary, gap: 2 },
  buttonDown: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
  label: { fontWeight: '800' as const },
});

interface ButtonProps {
  icon: IconName;
  label: string;
  size: number;
  /** Held buttons stay pressed while the thumb is down; tap buttons fire once on touch-down. */
  onDown: () => void;
  onUp?: () => void;
}

/**
 * One touch button on the native gesture recogniser (never the responder system): the thumbs of both hands hold a steering button and
 * jump or flip at the same moment. It reacts on touch-down (a game cannot wait for the finger to lift) and a thumb that slides off
 * does not let go until it lifts.
 */
function PadButton({ icon, label, size, onDown, onUp }: ButtonProps) {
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
  const compact = size < 70;
  return (
    <GestureDetector gesture={pan}>
      <View
        style={[styles.button, down && styles.buttonDown, { width: size, height: size, borderRadius: size / 2 }]}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <Icon name={icon} size={compact ? 20 : 28} color={down ? colors.onPrimary : colors.text} />
        {compact ? null : (
          <Text variant="caption" tone={down ? 'onPrimary' : 'primary'} style={styles.label} numberOfLines={1} adjustsFontSizeToFit>
            {label}
          </Text>
        )}
      </View>
    </GestureDetector>
  );
}

interface Props {
  held: MutableRefObject<HeldButtons>;
  onJump: () => void;
  onFlip: () => void;
}

/** Steering on the left thumb; jump, flip and the small boost / brake on the right. */
/** Drawn again only when its own buttons change: the numbers above it change several times a second. */
export const SubwayControls = memo(function SubwayControls({ held, onJump, onFlip }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { width } = useWindowDimensions();
  // Four big buttons share one row: 2 x 80 + 70 + 80 + gaps = 326 pt. Narrower phones shrink them so none is pushed off the screen.
  const k = Math.min(1, Math.max(0.7, (width - 2 * SIDE_PADDING - 12) / ROW_WIDTH));
  const big = Math.round(80 * k);
  const mid = Math.round(70 * k);
  const small = Math.round(48 * k);
  const set = (key: keyof HeldButtons, on: boolean) => () => {
    held.current[key] = on;
  };
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <View style={styles.cluster}>
        <PadButton icon="chevron-back" label={t('games.solo.subway.controls.left')} size={big} onDown={set('left', true)} onUp={set('left', false)} />
        <PadButton icon="chevron-forward" label={t('games.solo.subway.controls.right')} size={big} onDown={set('right', true)} onUp={set('right', false)} />
      </View>
      <View style={styles.column}>
        <View style={styles.small}>
          <PadButton icon="remove-circle-outline" label={t('games.solo.subway.controls.brake')} size={small} onDown={set('brake', true)} onUp={set('brake', false)} />
          <PadButton icon="flash-outline" label={t('games.solo.subway.controls.boost')} size={small} onDown={set('boost', true)} onUp={set('boost', false)} />
        </View>
        <View style={styles.cluster}>
          <PadButton icon="sync-outline" label={t('games.solo.subway.controls.flip')} size={mid} onDown={onFlip} />
          <PadButton icon="arrow-up-circle-outline" label={t('games.solo.subway.controls.jump')} size={big} onDown={onJump} />
        </View>
      </View>
    </View>
  );
});
