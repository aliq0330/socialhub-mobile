import { memo, useRef, useState } from 'react';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { useT } from '@/core/i18n';
import { useStyles, withAlpha, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';

import { BTN } from '../engine/sim';
import type { Field, Rect } from '../../../kit/arena/keys';
import { SKILLS, costOf, type Pair } from '../engine/skills';
import { PAD_KEYS, steerAt, type PadKey } from '../keys';

import { ICON_SHAPE, KeyCap, PadIcon, toneOf, type Mark } from './padArt';

const createStyles = (t: Theme) => ({
  key: { position: 'absolute' as const, alignItems: 'center' as const, justifyContent: 'center' as const },
  label: { fontSize: 12, lineHeight: 14, marginTop: 1, fontWeight: '800' as const },
  charge: { position: 'absolute' as const, left: 5, right: 5, bottom: 7, borderRadius: 12, backgroundColor: withAlpha(t.colors.warning, 0.5) },
});

const BIT: Record<PadKey, number> = { left: BTN.left, right: BTN.right, jump: BTN.jump, low: BTN.low, high: BTN.kick, super: BTN.power, second: BTN.second };

interface FaceProps { name: Mark; w: number; h: number; down: boolean; label: string | null; /** 0..1, only for a skill. */ charge?: number }

/** What a button looks like; the picture is drawn once and only moves when it is pressed. */
const Face = memo(function Face({ name, w, h, down, label, charge }: FaceProps) {
  const styles = useStyles(createStyles);
  const dim = charge !== undefined && charge < 1;
  const icon = Math.round(Math.min(((w - 10) * 0.98) / ICON_SHAPE, h * (label ? 0.53 : 0.64)));
  return (
    <View style={{ width: w, height: h, alignItems: 'center', justifyContent: 'center', paddingBottom: h * 0.09, transform: [{ translateY: down ? 3 : 0 }, { scale: down ? 0.94 : 1 }], opacity: down ? 0.92 : 1 }}>
      <KeyCap tone={toneOf(name, dim)} w={w} h={h} />
      {dim && charge > 0.04 ? <View style={[styles.charge, { height: `${Math.round(charge * 84)}%` }]} /> : null}
      {/* In a view of its own: on the web a bare picture would lie under the cap. */}
      <View><PadIcon name={name} height={icon} dim={dim} /></View>
      {label ? <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1} style={[styles.label, { color: dim ? toneOf(name, true).mark : toneOf(name).ink, maxWidth: w - 12 }]}>{label}</Text> : null}
    </View>
  );
});

interface KeyProps extends Omit<FaceProps, 'down'> { x: number; y: number; title: string }

/** A button that counts from the first touch until the finger goes, also while other fingers hold something else. */
function ActionKey({ x, y, title, onChange, ...face }: KeyProps & { onChange(down: boolean): void }) {
  const styles = useStyles(createStyles);
  const [down, setDown] = useState(false);
  const cb = useRef(onChange);
  cb.current = onChange;
  const pan = usePanGesture({ runOnJS: true, minDistance: 0, shouldCancelWhenOutside: false, hitSlop: 6, onBegin: () => { setDown(true); cb.current(true); }, onFinalize: () => { setDown(false); cb.current(false); } });
  return (
    <GestureDetector gesture={pan}>
      <View accessibilityRole="button" accessibilityLabel={title} style={[styles.key, { left: x - face.w / 2, top: y - face.h / 2, width: face.w, height: face.h }]}><Face {...face} down={down} /></View>
    </GestureDetector>
  );
}

/** An arrow: the thumb may slide over to the other one without lifting. */
function ArrowKey({ x, y, title, places, down, onSteer, ...face }: KeyProps & { places: Readonly<Record<string, Rect>>; down: boolean; onSteer(dir: -1 | 0 | 1): void }) {
  const styles = useStyles(createStyles);
  const at = useRef({ places, onSteer, x: 0, y: 0 });
  at.current = { places, onSteer, x: x - face.w / 2, y: y - face.h / 2 };
  const steer = (ex: number, ey: number) => at.current.onSteer(steerAt(at.current.x + ex, at.current.y + ey, at.current.places));
  const pan = usePanGesture({ runOnJS: true, minDistance: 0, shouldCancelWhenOutside: false, hitSlop: 6, onBegin: (e) => steer(e.x, e.y), onUpdate: (e) => steer(e.x, e.y), onFinalize: () => at.current.onSteer(0) });
  return (
    <GestureDetector gesture={pan}>
      <View accessibilityRole="button" accessibilityLabel={title} style={[styles.key, { left: x - face.w / 2, top: y - face.h / 2, width: face.w, height: face.h }]}><Face {...face} down={down} /></View>
    </GestureDetector>
  );
}

/** What is known of my two skills: which ones, and which of them are going on. */
export interface PadSkills { pair: Readonly<Pair>; energy: number; on: readonly number[] }

/** The strip under the pitch: seven buttons in the places the player chose, nothing of them over the game. */
export function Pad({ field, at, labels, skills, onKey }: { field: Field; at: Readonly<Record<string, Rect>>; labels: boolean; skills: PadSkills; onKey(bit: number, down: boolean): void }) {
  const t = useT();
  const [dir, setDir] = useState<-1 | 0 | 1>(0);
  const steer = (d: -1 | 0 | 1) => { if (d !== dir) setDir(d); onKey(BTN.left, d === -1); onKey(BTN.right, d === 1); };
  const words: Record<Exclude<PadKey, 'super' | 'second'>, [name: string, label: string | null]> = {
    left: [t('arcade.headball.steer'), null], right: [t('arcade.headball.steer'), null], jump: [t('arcade.headball.jump'), t('arcade.headball.jump')],
    low: [t('arcade.headball.lowName'), t('arcade.headball.low')], high: [t('arcade.headball.highName'), t('arcade.headball.high')],
  };
  // The keys are known on the screen; the strip counts from its own corner.
  const here = Object.fromEntries(Object.entries(at).map(([k, r]) => [k, { ...r, x: r.x - field.x, y: r.y - field.y }]));
  return (
    <View style={{ width: field.w, height: field.h }}>
      {PAD_KEYS.map((name) => {
        const r = here[name]!;
        const where = { x: r.x + r.w / 2, y: r.y + r.h / 2, w: r.w, h: r.h };
        if (name === 'super' || name === 'second') {
          const id = skills.pair[name === 'super' ? 0 : 1];
          const going = skills.on.includes(id);
          const word = going ? t('arcade.headball.loaded') : t(`arcade.headball.skill.${SKILLS[id]!}`);
          return <ActionKey key={name} {...where} name={SKILLS[id]!} title={`${t(`arcade.headball.skill.${SKILLS[id]!}`)}. ${t(`arcade.headball.skillLine.${SKILLS[id]!}`)}`} label={labels ? word : null} charge={going ? 1 : Math.min(1, skills.energy / costOf(id))} onChange={(d) => onKey(BIT[name], d)} />;
        }
        const p = { ...where, name, title: words[name][0], label: labels ? words[name][1] : null };
        if (name === 'left' || name === 'right') return <ArrowKey key={name} {...p} places={here} down={dir === (name === 'left' ? -1 : 1)} onSteer={steer} />;
        return <ActionKey key={name} {...p} onChange={(d) => onKey(BIT[name], d)} />;
      })}
    </View>
  );
}
