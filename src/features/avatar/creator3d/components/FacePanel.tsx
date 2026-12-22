import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Chip, Text } from '@/shared/components';

import {
  BROW_COLORS,
  BROW_COLOR_IDS,
  EYE_COLORS,
  EYE_COLOR_IDS,
  FACE_GROUPS,
  LIP_COLORS,
  LIP_COLOR_IDS,
  cleanFaceValue,
  faceValue,
  type BrowColorId,
  type EyeColorId,
  type FaceSliderId,
  type LipColorId,
} from '../engine/face';
import type { AvatarCreatorConfig } from '../engine/types';
import { browColorLabel, eyeColorLabel, faceGroupLabel, faceSliderLabel, lipColorLabel } from '../labels';

import { CreatorSlider } from './CreatorSlider';

const createStyles = (t: Theme) => ({
  root: { gap: 16 },
  chips: { flexDirection: 'row' as const, gap: 8 },
  sliders: { gap: 16 },
  colours: { gap: 10 },
  swatches: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  swatch: { width: 44, height: 44, borderRadius: 22 },
  swatchOn: { borderWidth: 3, borderColor: t.colors.text },
});

interface Props {
  config: AvatarCreatorConfig;
  onChange: (next: AvatarCreatorConfig) => void;
  /** Called when a face control is used (the creator then shows the face up close). */
  onFocusFace?: () => void;
}

/**
 * The face settings of the creator, for the man and the woman: eyes, brows, mouth and the face's shape as sliders (-100..+100,
 * 0 = as made), and the eye, brow and lip colours. A drag moves the 3D face live.
 */
export function FacePanel({ config, onChange, onFocusFace }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [group, setGroup] = useState<(typeof FACE_GROUPS)[number]['id']>('eyes');
  const sliders = FACE_GROUPS.find((g) => g.id === group)?.sliders ?? [];
  // the first two sit above the colours; the others follow them
  const first = sliders.slice(0, 2);
  const rest = sliders.slice(2);
  const changed = !!config.face || !!config.eyeColor || !!config.browColor || !!config.lipColor;

  const setValue = (id: FaceSliderId, v: number) => {
    onFocusFace?.();
    const face = { ...config.face };
    const clean = cleanFaceValue(v);
    if (clean === null) delete face[id];
    else face[id] = clean;
    const { face: _old, ...rest } = config;
    onChange(Object.keys(face).length ? { ...rest, face } : rest);
  };
  const setEye = (id: EyeColorId | null) => {
    onFocusFace?.();
    const { eyeColor: _old, ...rest } = config;
    onChange(id ? { ...rest, eyeColor: id } : rest);
  };
  const setBrow = (id: BrowColorId | null) => {
    onFocusFace?.();
    const { browColor: _old, ...rest } = config;
    onChange(id ? { ...rest, browColor: id } : rest);
  };
  const setLip = (id: LipColorId | null) => {
    onFocusFace?.();
    const { lipColor: _old, ...rest } = config;
    onChange(id ? { ...rest, lipColor: id } : rest);
  };
  const reset = () => {
    const { face: _f, eyeColor: _e, browColor: _b, lipColor: _l, ...rest } = config;
    onChange(rest);
  };

  const slider = (id: FaceSliderId) => (
    <CreatorSlider key={id} label={faceSliderLabel(id)} value={faceValue(config, id)} min={-1} max={1} step={0.05} onChange={(v) => setValue(id, v)} onCommit={(v) => setValue(id, v)} />
  );

  return (
    <View style={styles.root}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {FACE_GROUPS.map((g) => (
          <Chip
            key={g.id}
            label={faceGroupLabel(g.id)}
            selected={g.id === group}
            onPress={() => {
              setGroup(g.id);
              onFocusFace?.();
            }}
          />
        ))}
      </ScrollView>
      <View style={styles.sliders}>{first.map(slider)}</View>
      {group === 'eyes' ? <Swatches title={t('avatarCreator.ui.eyeColor')} ids={EYE_COLOR_IDS.slice(0, 6)} colours={EYE_COLORS} label={eyeColorLabel} value={config.eyeColor ?? null} onPick={setEye} /> : null}
      {group === 'brows' ? <Swatches title={t('avatarCreator.ui.browColor')} ids={BROW_COLOR_IDS} colours={BROW_COLORS} label={browColorLabel} value={config.browColor ?? null} onPick={setBrow} /> : null}
      {group === 'mouth' ? <Swatches title={t('avatarCreator.ui.lipColor')} ids={LIP_COLOR_IDS} colours={LIP_COLORS} label={lipColorLabel} value={config.lipColor ?? null} onPick={setLip} /> : null}
      {rest.length > 0 ? <View style={styles.sliders}>{rest.map(slider)}</View> : null}
      {group === 'eyes' ? <Swatches title={t('avatarCreator.ui.moreEyeColors')} ids={EYE_COLOR_IDS.slice(6)} colours={EYE_COLORS} label={eyeColorLabel} value={config.eyeColor ?? null} onPick={setEye} /> : null}
      {changed ? <Button label={t('avatarCreator.ui.faceReset')} compact variant="ghost" onPress={reset} /> : null}
    </View>
  );
}

/** A row of colours; tapping the chosen one again goes back to the painted colour. */
function Swatches<T extends string>({
  title,
  ids,
  colours,
  label,
  value,
  onPick,
}: {
  title: string;
  ids: readonly T[];
  colours: Readonly<Record<T, string>>;
  label: (id: T) => string;
  value: T | null;
  onPick: (id: T | null) => void;
}) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.colours}>
      <Text variant="captionStrong">{title}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.swatches} accessibilityRole="radiogroup">
        {ids.map((id) => (
          <Pressable
            key={id}
            accessibilityRole="radio"
            accessibilityLabel={label(id)}
            accessibilityState={{ selected: value === id }}
            onPress={() => onPick(value === id ? null : id)}
            // the colour is data (the colour itself), not a theme colour
            style={[styles.swatch, { backgroundColor: colours[id] }, value === id && styles.swatchOn]}
          />
        ))}
      </ScrollView>
    </View>
  );
}
