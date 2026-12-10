import { memo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Chip, Icon, Text } from '@/shared/components';

import { BROW_NONE, BROW_STYLES, HEIGHT_LIMITS_CM, applyBodyPreset, applyFacePreset, setMorph, skinTexturesFor, switchSex } from '../engine/config';
import { CREATOR_CLIPS, EXPRESSION_IDS } from '../engine/expressions';
import { heightRangeCm } from '../engine/morphEngine';
import { CLOTHING_COLORS, EYE_COLORS, HAIR_COLORS, SKIN_TINTS, isHex, type Swatch } from '../engine/palettes';
import { BODY_PRESETS, FACE_PRESETS, HEAD_SHAPE_MORPHS, groupsFor, slidersFor, type CreatorCategory } from '../engine/sliders';
import { SEXES, type AvatarCreatorConfig, type CreatorManifest, type DressSlot, type WardrobeSlot } from '../engine/types';
import { equip, itemsForSlot, setBeard, setHair } from '../engine/wardrobe';
import {
  bodyPresetLabel,
  clipLabel,
  clothingColorLabel,
  expressionLabel,
  eyeColorLabel,
  facePresetLabel,
  groupLabel,
  hairColorLabel,
  itemLabel,
  sexLabel,
  skinTextureLabel,
  skinTintLabel,
  sliderLabel,
} from '../labels';
import { CreatorSlider } from './CreatorSlider';

const createStyles = (t: Theme) => ({
  root: { gap: t.spacing.lg, paddingBottom: t.spacing.xl },
  group: { gap: t.spacing.sm },
  wrap: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  swatch: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: t.colors.border },
  swatchOn: { borderWidth: 3, borderColor: t.colors.primary },
  hexRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm },
  hexInput: {
    flex: 1,
    minHeight: 40,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surfaceSecondary,
    color: t.colors.text,
    paddingHorizontal: t.spacing.md,
  },
  sexRow: { flexDirection: 'row' as const, gap: t.spacing.md },
  sexCard: {
    flex: 1,
    minHeight: 64,
    borderRadius: t.radius.lg,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surfaceSecondary,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: t.spacing.xs,
  },
  sexCardOn: { borderColor: t.colors.primary, backgroundColor: t.colors.primarySoft },
});

interface Props {
  category: CreatorCategory;
  config: AvatarCreatorConfig;
  manifest: CreatorManifest;
  clip: string;
  onClip: (clip: string) => void;
  /** Live change while a slider is dragged (no undo step). */
  onPreview: (config: AvatarCreatorConfig) => void;
  /** A finished change: one undo step. */
  onCommit: (config: AvatarCreatorConfig) => void;
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.group}>
      <Text variant="captionStrong" tone="secondary" accessibilityRole="header">
        {label}
      </Text>
      {children}
    </View>
  );
}

/** Colour dots (data colours, not theme colours) plus a HEX field for any custom colour. */
function ColourPicker({ swatches, value, label, onPick }: { swatches: readonly Swatch[]; value: string; label: (id: string) => string; onPick: (hex: string) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [text, setText] = useState('');
  const [bad, setBad] = useState(false);
  const apply = () => {
    const hex = text.trim().startsWith('#') ? text.trim() : `#${text.trim()}`;
    if (!isHex(hex)) {
      setBad(true);
      return;
    }
    setBad(false);
    onPick(hex.toUpperCase());
  };
  return (
    <View style={styles.group}>
      <View style={styles.wrap}>
        {swatches.map((s) => (
          <Pressable
            key={s.id}
            accessibilityRole="button"
            accessibilityLabel={label(s.id)}
            accessibilityState={{ selected: value.toUpperCase() === s.hex.toUpperCase() }}
            onPress={() => onPick(s.hex)}
            style={[styles.swatch, { backgroundColor: s.hex }, value.toUpperCase() === s.hex.toUpperCase() && styles.swatchOn]}
          />
        ))}
      </View>
      <View style={styles.hexRow}>
        <View style={[styles.swatch, { backgroundColor: isHex(value) ? value : undefined }]} />
        <TextInput
          style={styles.hexInput}
          value={text}
          onChangeText={setText}
          placeholder={value}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={7}
          accessibilityLabel={t('avatarCreator.ui.customColour')}
          onSubmitEditing={apply}
        />
        <Button label={t('avatarCreator.ui.applyColour')} variant="secondary" onPress={apply} />
      </View>
      {bad ? (
        <Text variant="caption" tone="danger">
          {t('avatarCreator.ui.invalidColour')}
        </Text>
      ) : null}
    </View>
  );
}

/** Item chips of one wardrobe slot, with "None" where the slot may stay empty. */
function ItemChips({ ids, value, allowNone, onPick }: { ids: readonly string[]; value: string | null | undefined; allowNone: boolean; onPick: (id: string | null) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  return (
    <View style={styles.wrap}>
      {allowNone ? <Chip label={t('avatarCreator.ui.none')} selected={!value} onPress={() => onPick(null)} /> : null}
      {ids.map((id) => (
        <Chip key={id} label={itemLabel(id)} selected={value === id} onPress={() => onPick(id)} />
      ))}
    </View>
  );
}

const DRESS: Readonly<Record<'clothing' | 'accessories', readonly DressSlot[]>> = {
  clothing: ['top', 'outer', 'bottom', 'fullBody', 'shoes'],
  accessories: ['hat', 'glasses', 'necklace', 'wrist', 'ring', 'earrings'],
};
const MUST_WEAR: ReadonlySet<DressSlot> = new Set(['bottom']);

/** The controls of one category. Every control changes real geometry, materials or items of the 3D model. */
export const CreatorPanel = memo(function CreatorPanel({ category, config, manifest, clip, onClip, onPreview, onCommit }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const sex = config.sex;
  const a = config.appearance;
  const look = (patch: Partial<AvatarCreatorConfig['appearance']>) => onCommit({ ...config, appearance: { ...a, ...patch } });

  const sliderGroups = groupsFor(category, sex).map((g) => (
    <Group key={g} label={groupLabel(g)}>
      {slidersFor(category, sex)
        .filter((s) => s.group === g)
        .map((s) => (
          <CreatorSlider
            key={s.id}
            label={sliderLabel(s.id)}
            value={config.morphs[s.id] ?? 0}
            min={-1}
            max={1}
            centre={0}
            onChange={(v) => onPreview(setMorph(config, s.id, v))}
            onCommit={(v) => onCommit(setMorph(config, s.id, v))}
          />
        ))}
    </Group>
  ));

  const slotIds = (slot: WardrobeSlot) => itemsForSlot(manifest, slot);

  const itemColours = (slots: readonly DressSlot[]) =>
    slots
      .map((slot) => config.clothing[slot])
      .filter((id): id is string => !!id)
      .map((id) => (
        <Group key={`c_${id}`} label={t('avatarCreator.group.itemColor', { item: itemLabel(id) })}>
          <ColourPicker swatches={CLOTHING_COLORS} value={config.clothingColors[id] ?? '#FFFFFF'} label={clothingColorLabel} onPick={(hex) => onCommit({ ...config, clothingColors: { ...config.clothingColors, [id]: hex } })} />
        </Group>
      ));

  switch (category) {
    case 'gender':
      return (
        <View style={styles.root}>
          <Group label={groupLabel('sex')}>
            <View style={styles.sexRow}>
              {SEXES.map((s) => (
                <Pressable key={s} accessibilityRole="button" accessibilityState={{ selected: sex === s }} onPress={() => onCommit(switchSex(config, s))} style={[styles.sexCard, sex === s && styles.sexCardOn]}>
                  <Icon name={s === 'male' ? 'male-outline' : 'female-outline'} tone={sex === s ? 'accent' : 'secondary'} />
                  <Text variant="bodyStrong">{sexLabel(s)}</Text>
                </Pressable>
              ))}
            </View>
            <Text variant="caption" tone="secondary">
              {t('avatarCreator.ui.switchSexNote')}
            </Text>
          </Group>
        </View>
      );
    case 'body': {
      const range = heightRangeCm(config, manifest);
      const min = Math.max(HEIGHT_LIMITS_CM.min, Math.ceil(range.min));
      const max = Math.min(HEIGHT_LIMITS_CM.max, Math.floor(range.max));
      return (
        <View style={styles.root}>
          <Group label={groupLabel('height')}>
            <CreatorSlider
              label={groupLabel('height')}
              value={Math.min(max, Math.max(min, config.heightCm))}
              min={min}
              max={max}
              step={1}
              format={(v) => t('avatarCreator.ui.heightValue', { cm: Math.round(v) })}
              onChange={(v) => onPreview({ ...config, heightCm: v })}
              onCommit={(v) => onCommit({ ...config, heightCm: v })}
            />
          </Group>
          <Group label={groupLabel('bodyType')}>
            <View style={styles.wrap}>
              {Object.keys(BODY_PRESETS).map((id) => (
                <Chip key={id} label={bodyPresetLabel(id)} onPress={() => onCommit(applyBodyPreset(config, id))} />
              ))}
            </View>
          </Group>
          {sliderGroups}
        </View>
      );
    }
    case 'face': {
      const current = Object.entries(FACE_PRESETS).find(([, p]) => Object.keys(p).every((k) => (config.morphs[k] ?? 0) === p[k]) && HEAD_SHAPE_MORPHS.every((k) => (config.morphs[k] ?? 0) === (p[k] ?? 0)))?.[0];
      return (
        <View style={styles.root}>
          <Group label={groupLabel('faceShape')}>
            <View style={styles.wrap}>
              {Object.keys(FACE_PRESETS).map((id) => (
                <Chip key={id} label={facePresetLabel(id)} selected={current === id} onPress={() => onCommit(applyFacePreset(config, id))} />
              ))}
            </View>
          </Group>
          {sliderGroups}
        </View>
      );
    }
    case 'hair':
      return (
        <View style={styles.root}>
          <Group label={groupLabel('hairStyle')}>
            <ItemChips ids={slotIds('hair')} value={config.hair.styleId} allowNone onPick={(id) => onCommit(setHair(config, id))} />
          </Group>
          <Group label={groupLabel('hairColor')}>
            <ColourPicker swatches={HAIR_COLORS} value={a.hairColor} label={hairColorLabel} onPick={(hex) => look({ hairColor: hex })} />
          </Group>
          {slotIds('beard').length ? (
            <>
              <Group label={groupLabel('beardStyle')}>
                <ItemChips ids={slotIds('beard')} value={config.beard.styleId} allowNone onPick={(id) => onCommit(setBeard(config, id))} />
              </Group>
              <Group label={groupLabel('beardColor')}>
                <ColourPicker swatches={HAIR_COLORS} value={a.beardColor} label={hairColorLabel} onPick={(hex) => look({ beardColor: hex })} />
              </Group>
            </>
          ) : null}
        </View>
      );
    case 'eyes': {
      const eyeChips = (value: string, onPick: (id: string) => void) => (
        <View style={styles.wrap}>
          {EYE_COLORS.map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityLabel={eyeColorLabel(c.id)}
              accessibilityState={{ selected: value === c.id }}
              onPress={() => onPick(c.id)}
              style={[styles.swatch, { backgroundColor: c.hex }, value === c.id && styles.swatchOn]}
            />
          ))}
        </View>
      );
      return (
        <View style={styles.root}>
          <Group label={groupLabel('eyeColor')}>{eyeChips(a.eyeColorLeft === a.eyeColorRight ? a.eyeColorLeft : '', (id) => look({ eyeColorLeft: id, eyeColorRight: id }))}</Group>
          <Group label={groupLabel('eyeLeft')}>{eyeChips(a.eyeColorLeft, (id) => look({ eyeColorLeft: id }))}</Group>
          <Group label={groupLabel('eyeRight')}>{eyeChips(a.eyeColorRight, (id) => look({ eyeColorRight: id }))}</Group>
          <CreatorSlider
            label={groupLabel('irisSize')}
            value={a.irisSize}
            min={-1}
            max={1}
            format={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}`}
            onChange={(v) => onPreview({ ...config, appearance: { ...a, irisSize: v } })}
            onCommit={(v) => look({ irisSize: v })}
          />
          {sliderGroups}
        </View>
      );
    }
    case 'brows':
      return (
        <View style={styles.root}>
          <Group label={groupLabel('browStyle')}>
            <View style={styles.wrap}>
              {BROW_STYLES.map((id, i) => (
                <Chip key={id} label={t('avatarCreator.ui.browStyleN', { n: i + 1 })} selected={a.browStyle === id} onPress={() => look({ browStyle: id })} />
              ))}
              <Chip label={t('avatarCreator.ui.browNone')} selected={a.browStyle === BROW_NONE} onPress={() => look({ browStyle: BROW_NONE })} />
            </View>
          </Group>
          <Group label={groupLabel('browColor')}>
            <ColourPicker swatches={HAIR_COLORS} value={a.browColor} label={hairColorLabel} onPick={(hex) => look({ browColor: hex })} />
          </Group>
          {sliderGroups}
        </View>
      );
    case 'skin':
      return (
        <View style={styles.root}>
          <Group label={groupLabel('skinTexture')}>
            <View style={styles.wrap}>
              {skinTexturesFor(sex).map((id) => (
                <Chip key={id} label={skinTextureLabel(id)} selected={a.skinTexture === id} onPress={() => look({ skinTexture: id })} />
              ))}
            </View>
          </Group>
          <Group label={groupLabel('skinTint')}>
            <ColourPicker swatches={SKIN_TINTS} value={a.skinTint} label={skinTintLabel} onPick={(hex) => look({ skinTint: hex })} />
          </Group>
          <CreatorSlider
            label={groupLabel('skinGloss')}
            value={a.skinGloss}
            min={0}
            max={1}
            format={(v) => `${Math.round(v * 100)}`}
            onChange={(v) => onPreview({ ...config, appearance: { ...a, skinGloss: v } })}
            onCommit={(v) => look({ skinGloss: v })}
          />
          <CreatorSlider
            label={groupLabel('freckles')}
            value={a.freckles}
            min={0}
            max={1}
            format={(v) => `${Math.round(v * 100)}`}
            onChange={(v) => onPreview({ ...config, appearance: { ...a, freckles: v } })}
            onCommit={(v) => look({ freckles: v })}
          />
          <CreatorSlider
            label={groupLabel('moles')}
            value={a.moles}
            min={0}
            max={1}
            format={(v) => `${Math.round(v * 100)}`}
            onChange={(v) => onPreview({ ...config, appearance: { ...a, moles: v } })}
            onCommit={(v) => look({ moles: v })}
          />
        </View>
      );
    case 'clothing':
    case 'accessories': {
      const slots = DRESS[category].filter((slot) => slotIds(slot).length > 0);
      return (
        <View style={styles.root}>
          {slots.map((slot) => (
            <Group key={slot} label={groupLabel(slot)}>
              <ItemChips ids={slotIds(slot)} value={config.clothing[slot]} allowNone={!MUST_WEAR.has(slot) || !!config.clothing.fullBody} onPick={(id) => onCommit(equip(config, slot, id))} />
            </Group>
          ))}
          {itemColours(slots)}
        </View>
      );
    }
    case 'animation':
      return (
        <View style={styles.root}>
          <Group label={groupLabel('expression')}>
            <View style={styles.wrap}>
              {EXPRESSION_IDS.map((id) => (
                <Chip key={id} label={expressionLabel(id)} selected={config.expression === id} onPress={() => onCommit({ ...config, expression: id })} />
              ))}
            </View>
          </Group>
          <Group label={groupLabel('clip')}>
            <View style={styles.wrap}>
              {CREATOR_CLIPS.map((c) => (
                <Chip key={c} label={clipLabel(c)} selected={clip === c} onPress={() => onClip(c)} />
              ))}
            </View>
          </Group>
        </View>
      );
    default:
      return <View style={styles.root}>{sliderGroups}</View>;
  }
});
