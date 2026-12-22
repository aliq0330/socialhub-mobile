import { useRef, useState, type MutableRefObject } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

import { addLook, dragToRadians, press, stickCurve, type InputState } from '../client/input.ts';
import { STICK_MARGIN, type BUTTONS, type Places } from '../client/layout.ts';
import { BTN } from '../engine/movement.ts';

/**
 * Phone controls (landscape): the left thumb moves with a joystick (pushed all the way forward it sprints), the right thumb turns
 * the view by dragging anywhere on the free screen or on the fire button, and round buttons sit around the right thumb: fire, aim,
 * reload, jump, crouch, use (plant / defuse / pick up) and switch weapon. Their places, sizes and strengths are the player's own
 * (client/layout.ts, HudEditor). Every control is a native gesture recogniser, so a thumb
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

/** What each button shows; the editor draws the same ones. */
export const PAD_ICONS: Record<Exclude<(typeof BUTTONS)[number], 'stick'>, IconName> = {
  fire: 'radio-button-on',
  fire2: 'radio-button-on',
  aim: 'scan-outline',
  jump: 'arrow-up',
  crouch: 'chevron-down',
  reload: 'refresh',
  switch: 'swap-horizontal',
  use: 'hand-left-outline',
};

/** A button's look, without its touch. */
export function PadFace({ icon, label, size, on = false, lit = false }: { icon: IconName; label: string; size: number; on?: boolean; lit?: boolean }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={[styles.pad, lit && styles.padLit, on && styles.padDown, { width: size, height: size, borderRadius: size / 2 }]}>
      <Icon name={icon} size={Math.round(size * 0.38)} color={on ? colors.onPrimary : colors.onHud} />
      {size >= 56 ? (
        <Text style={[styles.padLabel, { color: on ? colors.onPrimary : colors.onHud }]} numberOfLines={1} adjustsFontSizeToFit>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

/** The stick's look at rest, for the editor. */
export function StickFace({ size }: { size: number }) {
  const styles = useStyles(createStyles);
  const knob = Math.round(size * 0.42);
  return (
    <View style={[styles.stickBase, { position: 'relative', width: size, height: size, borderRadius: size / 2 }]}>
      <View style={[styles.knob, { width: knob, height: knob, borderRadius: knob / 2 }]} />
    </View>
  );
}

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
  return (
    <GestureDetector gesture={pan}>
      <View accessibilityRole="button" accessibilityLabel={label}>
        <PadFace icon={icon} label={label} size={size} lit={lit} on={down || active} />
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
      <View style={{ width: size + STICK_MARGIN * 2, height: size + STICK_MARGIN * 2, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="adjustable" accessibilityLabel={t('nightfall.controls.move')}>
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
  places: Places;
  holdToAim: boolean;
  aimOn: boolean;
  canUse: boolean;
  crouchOn: boolean;
  onToggleCrouch: () => void;
}

export function TouchControls({ input, look, places, holdToAim, aimOn, canUse, crouchOn, onToggleCrouch }: Props) {
  const t = useT();
  const { width } = useWindowDimensions();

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

  const button = (id: keyof typeof PAD_ICONS, more: Pick<PadProps, 'onChange' | 'onDrag' | 'lit' | 'active'>) => {
    const p = places[id];
    if (p.hidden) return null;
    const size = Math.round(p.w);
    return (
      <View style={{ position: 'absolute', left: p.x - size / 2, top: p.y - size / 2, opacity: p.opacity }}>
        <Pad icon={PAD_ICONS[id]} label={t(`nightfall.controls.${id === 'fire2' ? 'fire' : id}`)} size={size} {...more} />
      </View>
    );
  };
  const st = places.stick;
  const reachOf = st.w + STICK_MARGIN * 2;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <LookSurface onLook={onLook} />
      <View style={{ position: 'absolute', left: st.x - reachOf / 2, top: st.y - reachOf / 2, opacity: st.opacity }}>
        <Stick size={st.w} input={input} sprintAt={0.92} />
      </View>
      {button('reload', { onChange: tap(BTN.RELOAD) })}
      {button('switch', { onChange: cycle })}
      {button('use', { onChange: hold(BTN.USE), lit: canUse })}
      {button('aim', { onChange: aim, active: aimOn })}
      {button('crouch', { onChange: crouch, active: crouchOn })}
      {button('jump', { onChange: tap(BTN.JUMP) })}
      {button('fire2', { onChange: hold(BTN.FIRE), onDrag: onLook })}
      {button('fire', { onChange: hold(BTN.FIRE), onDrag: onLook })}
    </View>
  );
}
