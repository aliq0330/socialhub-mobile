import { useMemo, useRef, useState } from 'react';
import { PanResponder, View } from 'react-native';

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

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_e, g) => {
          const len = Math.hypot(g.dx, g.dy);
          const k = len > RADIUS ? RADIUS / len : 1;
          const x = g.dx * k;
          const y = g.dy * k;
          setOffset({ x, y });
          cb.current(x / RADIUS, y / RADIUS);
        },
        onPanResponderRelease: () => {
          setOffset({ x: 0, y: 0 });
          cb.current(0, 0);
        },
        onPanResponderTerminate: () => {
          setOffset({ x: 0, y: 0 });
          cb.current(0, 0);
        },
      }),
    [],
  );

  return (
    <View style={styles.base} {...responder.panHandlers} accessibilityLabel={t('multiplayer.joystick.movementJoystick')} accessibilityRole="adjustable">
      <View style={[styles.knob, { transform: [{ translateX: offset.x }, { translateY: offset.y }] }]} />
    </View>
  );
}
