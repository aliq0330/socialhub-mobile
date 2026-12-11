import { useRef, useState } from 'react';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { useStyles, type Theme } from '@/core/theme';
import { useT } from '@/core/i18n';

const SIZE = 132;
const KNOB = 56;
const RADIUS = (SIZE - KNOB) / 2 + 8;

const createStyles = (t: Theme) => ({
  base: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: t.colors.overlay, borderWidth: 2, borderColor: t.colors.border, alignItems: 'center' as const, justifyContent: 'center' as const },
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: t.colors.primary, opacity: 0.9 },
});

interface JoystickProps {
  /** Screen-space direction, each axis -1..1 (x right, y down). (0,0) when released. */
  onChange: (x: number, y: number) => void;
}

/** Left-thumb virtual joystick. Large touch target, springs back to the centre on release. */
export function Joystick({ onChange }: JoystickProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const cb = useRef(onChange);
  cb.current = onChange;

  const reset = () => {
    setOffset({ x: 0, y: 0 });
    cb.current(0, 0);
  };
  // Native gesture recogniser, not the responder system: a second finger on the 3D view (camera) must work while this thumb holds the stick.
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onUpdate: (e) => {
      const len = Math.hypot(e.translationX, e.translationY);
      const k = len > RADIUS ? RADIUS / len : 1;
      const x = e.translationX * k;
      const y = e.translationY * k;
      setOffset({ x, y });
      cb.current(x / RADIUS, y / RADIUS);
    },
    onFinalize: reset,
  });

  return (
    <GestureDetector gesture={pan}>
      <View style={styles.base} accessibilityLabel={t('multiplayer.joystick.movementJoystick')} accessibilityRole="adjustable">
        <View style={[styles.knob, { transform: [{ translateX: offset.x }, { translateY: offset.y }] }]} />
      </View>
    </GestureDetector>
  );
}
