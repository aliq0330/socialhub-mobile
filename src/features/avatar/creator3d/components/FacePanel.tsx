import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Svg, { Circle } from 'react-native-svg';

import { useT } from '@/core/i18n';

import { CREATOR_EYE_COLORS, RULER_TICKS, rulerTick, rulerValue, signedPercent } from '../engine/creatorPanels';
import { BROW_COLORS, BROW_COLOR_IDS, EYE_COLORS, FACE_GROUPS, LIP_COLORS, LIP_COLOR_IDS, cleanFaceValue, faceValue, type FaceSliderId } from '../engine/face';
import type { AvatarCreatorConfig } from '../engine/types';
import { browColorLabel, eyeColorLabel, faceGroupLabel, faceShortLabel, faceSliderLabel, lipColorLabel } from '../labels';

import { CreatorText, HEAVY, ICONS, LineIcon, MEDIUM, OriginalSwatch, Press, WordTab, useCreatorColors } from './creatorUi';

interface Props {
  config: AvatarCreatorConfig;
  /** `kind` names the control: a drag of one control is one undo step. */
  onChange: (next: AvatarCreatorConfig, kind: string) => void;
}

type ColorKey = 'eyeColor' | 'browColor' | 'lipColor';

/**
 * "Yüz": one setting at a time. The rings show the value of every setting of the chosen part of the face and pick the one the ruler
 * below sets; under it the colours of that part (eyes, brows, lips).
 */
export function FacePanel({ config, onChange }: Props) {
  const t = useT();
  const c = useCreatorColors();
  const [group, setGroup] = useState(FACE_GROUPS[0]!);
  const [picked, setPicked] = useState<FaceSliderId>('eyeSize');
  const slider = group.sliders.includes(picked) ? picked : group.sliders[0]!;

  const setValue = (v: number) => {
    const face = { ...config.face };
    const clean = cleanFaceValue(v);
    if (clean === null) delete face[slider];
    else face[slider] = clean;
    const { face: _old, ...rest } = config;
    onChange(Object.keys(face).length ? { ...rest, face } : rest, slider);
  };
  const setColor = (key: ColorKey, id: string | null) => {
    const { [key]: _old, ...rest } = config;
    onChange((id ? { ...rest, [key]: id } : rest) as AvatarCreatorConfig, '');
  };
  const reset = () => {
    const { face: _f, eyeColor: _e, browColor: _b, lipColor: _l, ...rest } = config;
    onChange(rest, '');
  };

  const colours: { key: ColorKey; title: string; ids: readonly string[]; hex: Readonly<Record<string, string>>; label: (id: string) => string } | null =
    group.id === 'eyes'
      ? { key: 'eyeColor', title: t('avatarCreator.ui.eyeColor'), ids: CREATOR_EYE_COLORS, hex: EYE_COLORS, label: eyeColorLabel }
      : group.id === 'brows'
        ? { key: 'browColor', title: t('avatarCreator.ui.browColor'), ids: BROW_COLOR_IDS, hex: BROW_COLORS, label: browColorLabel }
        : group.id === 'mouth'
          ? { key: 'lipColor', title: t('avatarCreator.ui.lipColor'), ids: LIP_COLOR_IDS, hex: LIP_COLORS, label: lipColorLabel }
          : null;

  return (
    <View>
      <View style={{ height: 44, paddingRight: 12, flexDirection: 'row', alignItems: 'center' }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ gap: 20, paddingHorizontal: 20 }}>
          {FACE_GROUPS.map((g) => (
            <WordTab key={g.id} label={faceGroupLabel(g.id)} on={g.id === group.id} onPress={() => setGroup(g)} />
          ))}
        </ScrollView>
        <Pressable accessibilityRole="button" accessibilityLabel={t('avatarCreator.ui.faceReset')} onPress={reset} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <LineIcon paths={ICONS.reset} size={19} color={c.text2} />
        </Pressable>
      </View>

      <ScrollView key={group.id} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, gap: 6, paddingHorizontal: 16, paddingTop: 2 }}>
        {group.sliders.map((id) => (
          <Ring key={id} id={id} value={faceValue(config, id)} on={id === slider} onPress={() => setPicked(id)} />
        ))}
      </ScrollView>

      <Ruler label={faceSliderLabel(slider)} value={faceValue(config, slider)} onChange={setValue} />

      {colours ? (
        <ScrollView key={colours.key} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16 }} accessibilityLabel={colours.title}>
          {[null, ...colours.ids].map((id) => {
            const on = (config[colours.key] ?? null) === id;
            return (
              <Press key={id ?? 'original'} label={`${colours.title}: ${id ? colours.label(id) : t('avatarCreator.ui.colorOriginal')}`} selected={on} onPress={() => setColor(colours.key, id)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                {/* the colour is data (the colour itself), not a theme colour */}
                {id ? <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colours.hex[id] }} /> : <OriginalSwatch />}
                <View pointerEvents="none" style={[{ position: 'absolute' }, on ? { width: 41, height: 41, borderRadius: 20.5, borderWidth: 2.5, borderColor: c.accent } : { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: c.tick }]} />
              </Press>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}

const RING = 2 * Math.PI * 24.5;

/** One setting: its value inside a ring that fills clockwise for more and the other way for less. */
function Ring({ id, value, on, onPress }: { id: FaceSliderId; value: number; on: boolean; onPress: () => void }) {
  const c = useCreatorColors();
  return (
    <Press label={`${faceSliderLabel(id)} ${signedPercent(value)}`} selected={on} onPress={onPress} style={{ flexGrow: 1, minWidth: 84, alignItems: 'center', gap: 5 }}>
      <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.text : c.clear }}>
        <Svg width={52} height={52} viewBox="0 0 52 52" fill="none" style={{ position: 'absolute', transform: [{ scaleX: value < 0 ? -1 : 1 }] }}>
          <Circle cx={26} cy={26} r={24.5} stroke={c.line} strokeWidth={2} />
          {value !== 0 ? <Circle cx={26} cy={26} r={24.5} stroke={c.accent} strokeWidth={3} strokeLinecap="round" strokeDasharray={[Math.abs(value) * RING, RING]} transform="rotate(-90 26 26)" /> : null}
        </Svg>
        <CreatorText weight={HEAVY} color={on ? c.bg : c.text} maxFontSizeMultiplier={1} style={{ fontVariant: ['tabular-nums'] }}>
          {signedPercent(value)}
        </CreatorText>
      </View>
      <CreatorText size={12} weight={MEDIUM} color={on ? c.text : c.text2} numberOfLines={1}>
        {faceShortLabel(id)}
      </CreatorText>
    </Press>
  );
}

/** The ruler: -100 to +100, lit from the middle to the value. The whole strip follows the finger. */
function Ruler({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const c = useCreatorColors();
  const [width, setWidth] = useState(0);
  const live = useRef({ width, value, onChange });
  live.current = { width, value, onChange };
  const set = useMemo(
    () => (x: number) => {
      const v = rulerValue(x, live.current.width);
      if (v !== live.current.value) live.current.onChange(v);
    },
    [],
  );
  const pan = usePanGesture({ runOnJS: true, minDistance: 0, onBegin: (e) => set(e.x), onUpdate: (e) => set(e.x) });
  const step = (d: number) => onChange(Math.min(1, Math.max(-1, Math.round((value + d) * 20) / 20)));
  return (
    <GestureDetector gesture={pan}>
      <View
        collapsable={false}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min: -100, max: 100, now: Math.round(value * 100), text: signedPercent(value) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 0.05 : -0.05)}
        hitSlop={{ left: 24, right: 24 }}
        style={{ height: 46, marginTop: 4, marginHorizontal: 24 }}
      >
        <View style={{ height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          {Array.from({ length: RULER_TICKS }, (_, i) => {
            const k = rulerTick(i, value);
            return <View key={i} style={{ width: 2, height: k.height, borderRadius: 1, backgroundColor: k.lit ? c.accent : k.middle ? c.text2 : c.tick }} />;
          })}
        </View>
        {/* the needle stands on a strip of the page colour, so the ticks do not touch it */}
        <View pointerEvents="none" style={{ position: 'absolute', top: 2, left: `${((value + 1) / 2) * 100}%`, width: 12, height: 42, marginLeft: -6, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}>
          <View style={{ width: 4, height: 34, borderRadius: 2, backgroundColor: c.accent }} />
        </View>
      </View>
    </GestureDetector>
  );
}
