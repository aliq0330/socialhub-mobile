import { useState } from 'react';
import { Pressable, View } from 'react-native';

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

const SWATCH = 34;

const createStyles = (t: Theme) => ({
  root: { gap: t.spacing.md },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: t.spacing.sm },
  title: { flex: 1 },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  sliders: { gap: t.spacing.sm },
  colours: { gap: t.spacing.xs },
  swatches: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, alignItems: 'center' as const, gap: 4 },
  swatch: {
    width: SWATCH,
    height: SWATCH,
    borderRadius: SWATCH / 2,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  swatchRing: { width: SWATCH + 8, height: SWATCH + 8, borderRadius: (SWATCH + 8) / 2, borderWidth: 2, borderColor: 'transparent', alignItems: 'center' as const, justifyContent: 'center' as const },
  swatchRingOn: { borderColor: t.colors.primary },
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

  return (
    <View style={styles.root}>
      {changed ? (
        <View style={styles.head}>
          <Text variant="caption" tone="secondary" style={styles.title}>
            {t('avatarCreator.ui.faceHint')}
          </Text>
          <Button label={t('avatarCreator.ui.faceReset')} compact variant="ghost" onPress={reset} />
        </View>
      ) : (
        <Text variant="caption" tone="secondary">
          {t('avatarCreator.ui.faceHint')}
        </Text>
      )}
      <View style={styles.chips}>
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
      </View>
      <View style={styles.sliders}>
        {sliders.map((id) => (
          <CreatorSlider
            key={id}
            label={faceSliderLabel(id)}
            value={faceValue(config, id)}
            min={-1}
            max={1}
            centre={0}
            step={0.05}
            onChange={(v) => setValue(id, v)}
            onCommit={(v) => setValue(id, v)}
          />
        ))}
      </View>
      {group === 'eyes' ? (
        <Swatches
          title={t('avatarCreator.ui.eyeColor')}
          asMade={t('avatarCreator.ui.colorAsMade')}
          ids={EYE_COLOR_IDS}
          colours={EYE_COLORS}
          label={eyeColorLabel}
          value={config.eyeColor ?? null}
          onPick={setEye}
        />
      ) : null}
      {group === 'brows' ? (
        <Swatches
          title={t('avatarCreator.ui.browColor')}
          asMade={t('avatarCreator.ui.colorAsMade')}
          ids={BROW_COLOR_IDS}
          colours={BROW_COLORS}
          label={browColorLabel}
          value={config.browColor ?? null}
          onPick={setBrow}
        />
      ) : null}
      {group === 'mouth' ? (
        <Swatches
          title={t('avatarCreator.ui.lipColor')}
          asMade={t('avatarCreator.ui.colorAsMade')}
          ids={LIP_COLOR_IDS}
          colours={LIP_COLORS}
          label={lipColorLabel}
          value={config.lipColor ?? null}
          onPick={setLip}
        />
      ) : null}
    </View>
  );
}

function Swatches<T extends string>({
  title,
  asMade,
  ids,
  colours,
  label,
  value,
  onPick,
}: {
  title: string;
  asMade: string;
  ids: readonly T[];
  colours: Readonly<Record<T, string>>;
  label: (id: T) => string;
  value: T | null;
  onPick: (id: T | null) => void;
}) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.colours}>
      <Text variant="caption" tone="secondary">
        {title}
      </Text>
      <View style={styles.swatches} accessibilityRole="radiogroup">
        <Chip label={asMade} selected={value === null} onPress={() => onPick(null)} />
        {ids.map((id) => (
          <Pressable
            key={id}
            accessibilityRole="radio"
            accessibilityLabel={label(id)}
            accessibilityState={{ selected: value === id }}
            hitSlop={2}
            onPress={() => onPick(id)}
            style={[styles.swatchRing, value === id && styles.swatchRingOn]}
          >
            {/* the colour is data (the colour itself), not a theme colour */}
            <View style={[styles.swatch, { backgroundColor: colours[id] }]} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}
