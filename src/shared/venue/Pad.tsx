import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

import { BIG, BIG_TALL, PAD, PAD_TALL } from './hudLayout';
import { PAD_ICONS, padGlyph, type PadGlyph, type PadStroke } from './padIcons';

/**
 * The buttons over a 3D room (RULES.md C.9): a flat soft square with a lower edge that it sinks onto when pressed. They are drawn, never glass (the 3D
 * budget), and look the same in both themes and in every game.
 */
const BODY = 'M28 4C46 4 52 10 52 28S46 52 28 52 4 46 4 28 10 4 28 4Z';
const HAIR = 'M28 4.7C45.4 4.7 51.3 10.6 51.3 28S45.4 51.3 28 51.3 4.7 45.4 4.7 28 10.6 4.7 28 4.7Z';
/** Field of the drawing; the edge lies 3 below the body. */
const FIELD = { w: 56, h: 58, edge: 3 };
const SINK = 2.5;

export type PadIconName = PadGlyph | IconName;

/** `ink`: one colour for all of it (on lime). Names without a drawing of their own are the app's icons. */
export function PadIcon({ name, size, ink }: { name: PadIconName; size: number; ink?: string }) {
  const { colors } = useTheme();
  const glyph = padGlyph(name);
  if (!glyph) return <Icon name={name as IconName} size={size} color={ink ?? colors.pad.ink} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {(PAD_ICONS[glyph] as readonly PadStroke[]).map((s, i) => {
        const color = ink ?? (s.lime ? colors.pad.lime : colors.pad.ink);
        return s.dot
          ? <Circle key={i} cx={s.dot[0]} cy={s.dot[1]} r={s.dot[2]} fill={color} />
          : <Path key={i} d={s.d} stroke={color} strokeWidth={s.w} strokeLinecap="round" strokeLinejoin="round" fill="none" />;
      })}
    </Svg>
  );
}

const createStyles = (t: Theme) => ({
  small: { width: PAD, height: PAD_TALL },
  big: { width: BIG, height: BIG_TALL },
  middle: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: (PAD_TALL * (FIELD.h - FIELD.w)) / FIELD.h, alignItems: 'center' as const, justifyContent: 'center' as const },
  words: { position: 'absolute' as const, left: 9, right: 9, top: 13, bottom: 12, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 2 },
  bigText: { fontSize: 14, lineHeight: 17, textAlign: 'center' as const },
  bigLong: { fontSize: 12, lineHeight: 14 },
  dot: { position: 'absolute' as const, right: 5, top: 4, width: 13, height: 13, borderRadius: 7, borderWidth: 2, borderColor: t.colors.pad.edge, backgroundColor: t.colors.pad.lime },
  off: { opacity: 0.5 },
  pill: { minHeight: 46, maxWidth: '100%' as const, borderRadius: 19, paddingLeft: 13, paddingRight: 17, paddingBottom: 3, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 9, backgroundColor: t.colors.pad.body, borderWidth: 1.3, borderColor: t.colors.pad.hair, borderBottomWidth: 3, borderBottomColor: t.colors.pad.edge },
  pillText: { color: t.colors.pad.ink, fontSize: 14, lineHeight: 18, flexShrink: 1 },
  down: { transform: [{ translateY: SINK }], borderBottomWidth: 1.3, marginBottom: 1.7 },
});

function Shape({ width, tall, tone, pressed }: { width: number; tall: number; tone: 'dark' | 'on' | 'lime'; pressed: boolean }) {
  const { pad } = useTheme().colors;
  const [body, edge] = tone === 'lime' ? [pad.lime, pad.limeEdge] : tone === 'on' ? [pad.on, pad.onEdge] : [pad.body, pad.edge];
  return (
    <Svg width={width} height={tall} viewBox={`0 0 ${FIELD.w} ${FIELD.h}`} style={StyleSheet.absoluteFill}>
      <Path d={BODY} transform={`translate(0 ${FIELD.edge})`} fill={edge} />
      <Path d={BODY} transform={`translate(0 ${pressed ? SINK : 0})`} fill={body} />
      {tone === 'dark' ? <Path d={HAIR} transform={`translate(0 ${pressed ? SINK : 0})`} fill="none" stroke={pad.hair} strokeWidth={1.3} /> : null}
    </Svg>
  );
}

/** One of the small buttons. `active`: what it opens is open. `on`: it is switched on (my microphone). `dot`: something new waits behind it. */
export function PadButton({ icon, label, active = false, on, dot = false, onPress }: { icon: PadIconName; label: string; active?: boolean; on?: boolean; dot?: boolean; onPress: () => void }) {
  const styles = useStyles(createStyles);
  const { pad } = useTheme().colors;
  return (
    <Pressable style={styles.small} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={on === undefined ? { expanded: active } : { selected: on }}>
      {({ pressed }) => (
        <>
          <Shape width={PAD} tall={PAD_TALL} tone={on ? 'lime' : active ? 'on' : 'dark'} pressed={pressed} />
          <View style={[styles.middle, pressed && { transform: [{ translateY: SINK }] }]}><PadIcon name={icon} size={26} ink={on ? pad.limeInk : undefined} /></View>
          {dot ? <View style={styles.dot} /> : null}
        </>
      )}
    </Pressable>
  );
}

/** What can be done where one stands. `main`: the big one for the right thumb, `soft` = dark instead of lime (taking a step back). The others are small bars. */
export interface HudStep { key: string; icon: PadIconName; label: string; spoken?: string; main?: boolean; soft?: boolean; disabled?: boolean; onPress: () => void }

export function BigButton({ step }: { step: HudStep }) {
  const styles = useStyles(createStyles);
  const { pad } = useTheme().colors;
  const ink = step.soft ? undefined : pad.limeInk;
  const long = step.label.length > 8;
  return (
    <Pressable style={[styles.big, step.disabled && styles.off]} disabled={step.disabled} onPress={step.onPress} accessibilityRole="button" accessibilityLabel={step.spoken ?? step.label} accessibilityState={{ disabled: !!step.disabled }}>
      {({ pressed }) => (
        <>
          <Shape width={BIG} tall={BIG_TALL} tone={step.soft ? 'dark' : 'lime'} pressed={pressed} />
          <View style={[styles.words, pressed && { transform: [{ translateY: SINK }] }]}>
            <PadIcon name={step.icon} size={long ? 26 : 33} ink={ink} />
            <Text variant="bodyStrong" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.bigText, long && styles.bigLong, { color: ink ?? pad.ink }]}>{step.label}</Text>
          </View>
        </>
      )}
    </Pressable>
  );
}

export function PadBar({ step }: { step: Omit<HudStep, 'key' | 'main' | 'soft'> }) {
  const styles = useStyles(createStyles);
  return (
    <Pressable style={({ pressed }) => [styles.pill, pressed && styles.down, step.disabled && styles.off]} disabled={step.disabled} onPress={step.onPress} accessibilityRole="button" accessibilityLabel={step.spoken ?? step.label}>
      <PadIcon name={step.icon} size={22} />
      <Text variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.pillText}>{step.label}</Text>
    </Pressable>
  );
}

/** The dark sheet the panels of a room are made of. */
export function PadPanel({ width, maxHeight, children }: { width: number; maxHeight: number; children: ReactNode }) {
  const { pad } = useTheme().colors;
  return <View style={{ width, maxHeight, borderRadius: 26, borderWidth: 1.3, borderColor: pad.hair, borderBottomWidth: 3, borderBottomColor: pad.edge, backgroundColor: pad.body, overflow: 'hidden' }}>{children}</View>;
}
