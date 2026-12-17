import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useT } from '@/core/i18n';
import { Icon, Text } from '@/shared/components';

import { sprintZone, type SprintZone } from '../engine/sprintLock';

const SIZE = 128;
const KNOB = 56;
const RADIUS = (SIZE - KNOB) / 2 + 8;
/** The run target above the stick: small, with its centre 140 pt above the stick's centre (`SPRINT_LOCK_PULL` is 112: the thumb's edge reaches it). */
const TARGET = 44;
const TARGET_GAP = 52;
const TOTAL_HEIGHT = SIZE + TARGET_GAP + TARGET;

const createStyles = (t: Theme) => ({
  wrap: { width: SIZE, height: TOTAL_HEIGHT },
  base: { position: 'absolute' as const, left: 0, bottom: 0, width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: t.colors.hudSoft, borderWidth: 1.5, borderColor: t.colors.hudLine, alignItems: 'center' as const, justifyContent: 'center' as const },
  baseHot: { borderColor: t.colors.primary },
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: t.colors.onHud, opacity: 0.82 },
  target: { position: 'absolute' as const, left: (SIZE - TARGET) / 2, top: 0, width: TARGET, height: TARGET, borderRadius: TARGET / 2, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 2, borderColor: t.colors.primary, backgroundColor: t.colors.primarySoft },
  targetArmed: { backgroundColor: t.colors.primary },
  targetOn: { backgroundColor: t.colors.primary },
  label: { position: 'absolute' as const, top: 0, left: SIZE / 2 + TARGET / 2 + 8, width: 168, paddingHorizontal: t.spacing.sm, paddingVertical: t.spacing.xs, borderRadius: t.radius.md, backgroundColor: t.colors.hud, borderWidth: 1, borderColor: t.colors.hudHair },
});

interface JoystickProps {
  /** Screen-space direction, each axis -1..1 (x right, y down). (0,0) when released. */
  onChange: (x: number, y: number) => void;
  /** True while running is locked on: the run button stays above the stick. */
  sprint: boolean;
  /** The thumb was released on the run target: lock running on. */
  onSprintLock: () => void;
  /** The thumb is on (true) or has left (false) the run target while still held: the character runs for as long as it stays there. */
  onSprintTrial: (on: boolean) => void;
  /** The run button was tapped while locked: back to normal pace. */
  onSprintStop: () => void;
}

/**
 * Left-thumb virtual joystick. Large touch target, springs back to the centre on release. Drag the thumb up and a run target appears above the
 * stick; while the thumb is on it the character already runs, and releasing there keeps running on (like auto-sprint in a shooter) until the run button there is tapped again.
 */
export function Joystick({ onChange, sprint, onSprintLock, onSprintTrial, onSprintStop }: JoystickProps) {
  const t = useT();
  const { colors } = useTheme();
  const styles = useStyles(createStyles);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [zone, setZone] = useState<SprintZone>('none');
  const zoneRef = useRef<SprintZone>('none');
  const cb = useRef(onChange);
  cb.current = onChange;
  const lockRef = useRef(onSprintLock);
  lockRef.current = onSprintLock;
  const trialRef = useRef(onSprintTrial);
  trialRef.current = onSprintTrial;

  const showZone = (z: SprintZone) => {
    if (zoneRef.current === z) return;
    const wasArmed = zoneRef.current === 'armed';
    zoneRef.current = z;
    setZone(z);
    if (z === 'armed' || wasArmed) trialRef.current(z === 'armed');
  };
  const reset = () => {
    setOffset({ x: 0, y: 0 });
    showZone('none');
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
      showZone(sprintZone(e.translationX, e.translationY));
      cb.current(x / RADIUS, y / RADIUS);
    },
    onFinalize: (e) => {
      // letting go while the thumb is on the run target locks running on (a cancelled gesture, e.g. a system interruption, does not)
      if (zoneRef.current === 'armed' && !e.canceled) lockRef.current();
      reset();
    },
  });

  const targetVisible = sprint || zone !== 'none';
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      {targetVisible ? (
        <>
          {sprint ? (
            <Pressable style={[styles.target, styles.targetOn]} hitSlop={10} onPress={onSprintStop} accessibilityRole="button" accessibilityState={{ selected: true }} accessibilityLabel={t('multiplayer.joystick.sprintStop')}>
              <Icon name="flash" size={22} color={colors.onPrimary} />
            </Pressable>
          ) : (
            <View style={[styles.target, zone === 'armed' && styles.targetArmed]} pointerEvents="none" accessibilityLabel={t('multiplayer.joystick.sprintTarget')}>
              <Icon name="flash" size={22} color={zone === 'armed' ? colors.onPrimary : colors.primary} />
            </View>
          )}
          <View style={styles.label} pointerEvents="none">
            <Text variant="caption" style={{ fontWeight: '700', color: colors.onHud }}>
              {sprint ? t('multiplayer.joystick.sprintOn') : t('multiplayer.joystick.sprintHint')}
            </Text>
            {sprint ? (
              <Text variant="caption" style={{ color: colors.onHud, opacity: 0.7 }}>
                {t('multiplayer.joystick.sprintStopHint')}
              </Text>
            ) : null}
          </View>
        </>
      ) : null}
      <GestureDetector gesture={pan}>
        <View style={[styles.base, (sprint || zone !== 'none') && styles.baseHot]} accessibilityLabel={t('multiplayer.joystick.movementJoystick')} accessibilityRole="adjustable">
          <View style={[styles.knob, { transform: [{ translateX: offset.x }, { translateY: offset.y }] }]} />
        </View>
      </GestureDetector>
    </View>
  );
}
