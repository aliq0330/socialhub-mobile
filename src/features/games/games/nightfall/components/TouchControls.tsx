import { useRef, useState, type MutableRefObject } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

import { addLook, dragToRadians, press, stickCurve, type InputState } from '../client/input.ts';
import { BTN } from '../engine/movement.ts';

/**
 * Phone controls (landscape): the left thumb moves with a joystick (pushed all the way forward it sprints), the right thumb turns
 * the view by dragging anywhere on the free screen or on the fire button, and round buttons sit around the right thumb: fire, aim,
 * reload, jump, crouch, use (plant / defuse / pick up) and switch weapon. Every control is a native gesture recogniser, so a thumb
 * on the joystick and a thumb on the view or a button work at the same time (RULES.md C.7).
 */
const createStyles = (t: Theme) => ({
  pad: { alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.hudSoft, borderWidth: 1.5, borderColor: t.colors.hudLine },
  padDown: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
  padLit: { borderColor: t.colors.warning, borderWidth: 2.5 },
  padLabel: { fontWeight: '800' as const, fontSize: 10, lineHeight: 12 },
  stickBase: { position: 'absolute' as const, backgroundColor: t.colors.hudSoft, borderWidth: 1.5, borderColor: t.colors.hudLine, alignItems: 'center' as const, justifyContent: 'center' as const },
  stickHot: { borderColor: t.colors.primary },
  knob: { backgroundColor: t.colors.onHud, opacity: 0.8 },
});

interface PadProps {
  icon: IconName;
  label: string;
  size: number;
  /** Hold-type button (fire, aim when held, crouch, sprint) or a tap. */
  onChange: (down: boolean) => void;
  /** Dragging on the button turns the view too (fire button). */
  onDrag?: (dx: number, dy: number) => void;
  lit?: boolean;
  active?: boolean;
}

function Pad({ icon, label, size, onChange, onDrag, lit, active }: PadProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [down, setDown] = useState(false);
  const cb = useRef({ onChange, onDrag });
  cb.current = { onChange, onDrag };
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    shouldCancelWhenOutside: false,
    onBegin: () => {
      setDown(true);
      cb.current.onChange(true);
    },
    onUpdate: (e) => cb.current.onDrag?.(e.changeX, e.changeY),
    onFinalize: () => {
      setDown(false);
      cb.current.onChange(false);
    },
  });
  const on = down || active;
  return (
    <GestureDetector gesture={pan}>
      <View
        style={[styles.pad, lit && styles.padLit, on && styles.padDown, { width: size, height: size, borderRadius: size / 2 }]}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <Icon name={icon} size={Math.round(size * 0.38)} color={on ? colors.onPrimary : colors.onHud} />
        {size >= 56 ? (
          <Text style={[styles.padLabel, { color: on ? colors.onPrimary : colors.onHud }]} numberOfLines={1} adjustsFontSizeToFit>
            {label}
          </Text>
        ) : null}
      </View>
    </GestureDetector>
  );
}

function Stick({ size, input, sprintAt }: { size: number; input: MutableRefObject<InputState>; sprintAt: number }) {
  const styles = useStyles(createStyles);
  const t = useT();
  const knob = Math.round(size * 0.42);
  const radius = (size - knob) / 2 + 10;
  // The knob moves without React: the finger reports up to 120 times a second, on the thread that also draws the game.
  const ox = useSharedValue(0);
  const oy = useSharedValue(0);
  const [hot, setHot] = useState(false);
  const knobAt = useAnimatedStyle(() => ({ transform: [{ translateX: ox.value }, { translateY: oy.value }] }));
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    shouldCancelWhenOutside: false,
    onBegin: () => setHot(true),
    onUpdate: (e) => {
      const len = Math.hypot(e.translationX, e.translationY);
      const k = len > radius ? radius / len : 1;
      const x = e.translationX * k;
      const y = e.translationY * k;
      ox.value = x;
      oy.value = y;
      const [mx, my] = stickCurve(x / radius, y / radius);
      input.current.moveX = mx;
      input.current.moveY = -my;
      // Pushed all the way forward: sprint.
      press(input.current, BTN.SPRINT, -my > sprintAt && Math.abs(mx) < 0.5);
    },
    onFinalize: () => {
      ox.value = 0;
      oy.value = 0;
      setHot(false);
      input.current.moveX = 0;
      input.current.moveY = 0;
      press(input.current, BTN.SPRINT, false);
    },
  });
  return (
    <GestureDetector gesture={pan}>
      <View style={{ width: size + 60, height: size + 60, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="adjustable" accessibilityLabel={t('nightfall.controls.move')}>
        <View style={[styles.stickBase, hot && styles.stickHot, { width: size, height: size, borderRadius: size / 2 }]}>
          <Animated.View style={[styles.knob, { width: knob, height: knob, borderRadius: knob / 2 }, knobAt]} />
        </View>
      </View>
    </GestureDetector>
  );
}

/** The free screen: dragging turns the view. */
export function LookSurface({ onLook }: { onLook: (dx: number, dy: number) => void }) {
  const cb = useRef(onLook);
  cb.current = onLook;
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onUpdate: (e) => cb.current(e.changeX, e.changeY),
  });
  return (
    <GestureDetector gesture={pan}>
      <View style={StyleSheet.absoluteFill} />
    </GestureDetector>
  );
}

interface Props {
  input: MutableRefObject<InputState>;
  /** Field of view (degrees) and multiplier for the current zoom, so dragging feels the same when aiming. */
  look: () => { fov: number; sensitivity: number; invertY: boolean };
  buttonScale: number;
  leftHanded: boolean;
  holdToAim: boolean;
  aimOn: boolean;
  canUse: boolean;
  crouchOn: boolean;
  onToggleCrouch: () => void;
}

export function TouchControls({ input, look, buttonScale, leftHanded, holdToAim, aimOn, canUse, crouchOn, onToggleCrouch }: Props) {
  const t = useT();
  const { width, height } = useWindowDimensions();
  const short = Math.min(width, height);
  const k = Math.max(0.75, Math.min(1.25, short / 390)) * buttonScale;
  const big = Math.round(78 * k);
  const mid = Math.round(58 * k);
  const small = Math.round(48 * k);
  const stick = Math.round(124 * k);

  const onLook = (dx: number, dy: number) => {
    const l = look();
    const yaw = dragToRadians(dx, width, l.fov, l.sensitivity);
    const pitch = dragToRadians(dy, width, l.fov, l.sensitivity) * (l.invertY ? -1 : 1);
    addLook(input.current, -yaw, -pitch);
  };
  const hold = (b: number) => (down: boolean) => press(input.current, b, down);
  const tap = (b: number) => (down: boolean) => {
    if (down) press(input.current, b, true);
    else press(input.current, b, false);
  };
  const aim = (down: boolean) => {
    if (holdToAim) press(input.current, BTN.AIM, down);
    else if (down) input.current.aimToggle = !input.current.aimToggle;
  };
  const cycle = (down: boolean) => {
    if (down) input.current.cycle = 1;
  };
  const crouch = (down: boolean) => {
    if (down) onToggleCrouch();
  };

  const right = (
    <View style={{ alignItems: 'flex-end', gap: 8 * k }} pointerEvents="box-none">
      <View style={{ flexDirection: 'row', gap: 10 * k, alignItems: 'flex-end' }} pointerEvents="box-none">
        <Pad icon="refresh" label={t('nightfall.controls.reload')} size={small} onChange={tap(BTN.RELOAD)} />
        <Pad icon="swap-horizontal" label={t('nightfall.controls.switch')} size={small} onChange={cycle} />
        <Pad icon="hand-left-outline" label={t('nightfall.controls.use')} size={small} onChange={hold(BTN.USE)} lit={canUse} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 * k, alignItems: 'flex-end' }} pointerEvents="box-none">
        <View style={{ gap: 10 * k }} pointerEvents="box-none">
          <Pad icon="scan-outline" label={t('nightfall.controls.aim')} size={mid} onChange={aim} active={aimOn} />
          <Pad icon="chevron-down" label={t('nightfall.controls.crouch')} size={mid} onChange={crouch} active={crouchOn} />
        </View>
        <View style={{ gap: 10 * k, alignItems: 'center' }} pointerEvents="box-none">
          <Pad icon="arrow-up" label={t('nightfall.controls.jump')} size={mid} onChange={tap(BTN.JUMP)} />
          <Pad icon="radio-button-on" label={t('nightfall.controls.fire')} size={big} onChange={hold(BTN.FIRE)} onDrag={onLook} />
        </View>
      </View>
    </View>
  );
  const left = (
    <View style={{ flexDirection: leftHanded ? 'row-reverse' : 'row', alignItems: 'flex-start', gap: 10 * k }} pointerEvents="box-none">
      <Stick size={stick} input={input} sprintAt={0.92} />
      <Pad icon="radio-button-on" label={t('nightfall.controls.fire')} size={small} onChange={hold(BTN.FIRE)} onDrag={onLook} />
    </View>
  );
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <LookSurface onLook={onLook} />
      <View style={{ position: 'absolute', left: 12, right: 12, bottom: 8, flexDirection: leftHanded ? 'row-reverse' : 'row', justifyContent: 'space-between', alignItems: 'flex-end' }} pointerEvents="box-none">
        {left}
        {right}
      </View>
    </View>
  );
}
