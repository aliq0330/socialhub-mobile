import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Chip, Segmented, Text, TextField } from '@/shared/components';

import { avatarClip } from '../engine/animations';
import { clothesFor } from '../engine/clothes';
import { AVATAR_HEIGHT_CM } from '../engine/config';
import { withSex } from '../engine/faceModels';
import { CLOTH_SWATCHES, WING_SWATCHES } from '../engine/swatches';
import { AVATAR_CLIPS, CLOTH_SLOTS, SEXES, type AvatarClipId, type AvatarCreatorConfig, type ClothId, type ClothSlot, type Sex, type WingId } from '../engine/types';
import { WINGS } from '../engine/wings';
import { clipLabel, clothLabel, clothSlotLabel, sexLabel, wingLabel } from '../labels';

import { FacePanel } from './FacePanel';

const createStyles = (t: Theme) => ({
  root: { gap: 12 },
  group: { gap: 8 },
  chips: { flexDirection: 'row' as const, gap: 8 },
  wrap: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  tiles: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 10 },
  tile: {
    flexBasis: '30%' as const,
    flexGrow: 1,
    height: 96,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: t.colors.surfaceSecondary,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 8,
    paddingHorizontal: 6,
  },
  tileOn: { borderColor: t.colors.text },
  square: { width: 40, height: 40, borderRadius: 14 },
});

export type PanelTab = 'body' | 'face' | 'clothes' | 'animation';
type ClothTab = ClothSlot | 'wings';

interface Props {
  config: AvatarCreatorConfig;
  onChange: (next: AvatarCreatorConfig) => void;
  tab: PanelTab;
  onTabChange: (tab: PanelTab) => void;
  /** The shoe slot is open (the stage then shows the feet). */
  onShoes?: (on: boolean) => void;
  /** The creator shows the face up close (`true`) while the face is being set, the whole body otherwise. */
  onFocusFace?: (on: boolean) => void;
  name: string;
  onNameChange: (name: string) => void;
  /** Extra controls of the "character" tab (view buttons, model facts). */
  characterExtra?: React.ReactNode;
}

function Tile({ label, colour, selected, onPress }: { label: string; colour: string; selected: boolean; onPress: () => void }) {
  const styles = useStyles(createStyles);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress} style={[styles.tile, selected && styles.tileOn]}>
      {/* the colour is data (it describes the garment), not a theme colour */}
      <View style={[styles.square, { backgroundColor: colour }]} />
      <Text variant="captionStrong" numberOfLines={2} style={{ fontSize: 11, lineHeight: 14, textAlign: 'center' }}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * The creator's panel below the stage, in four tabs: the character (man or woman, name, fixed body), the face (its model, eyes,
 * brows, mouth, shape, colours), the clothes (only garments made for that body are offered; the wings fit both) and the animation
 * that plays on the profile page.
 */
export function AvatarChoicePanel({ config, onChange, tab, onTabChange, onFocusFace, name, onNameChange, characterExtra, onShoes }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [slot, setSlot] = useState<ClothTab>('top');
  const current = avatarClip(config);

  const pickCloth = (at: ClothSlot, id: ClothId | null) => {
    onFocusFace?.(false);
    const next: AvatarCreatorConfig = { ...config };
    if (id === null) delete next[at];
    else next[at] = id;
    onChange(next);
  };
  // the wings fit both bodies and stay when the body changes
  const pickWings = (id: WingId | null) => {
    onFocusFace?.(false);
    const next: AvatarCreatorConfig = { ...config };
    if (id === null) delete next.wings;
    else next.wings = id;
    onChange(next);
  };
  const pickClip = (animation: AvatarClipId) => {
    onFocusFace?.(false);
    onChange({ ...config, animation });
  };
  const change = (next: PanelTab) => {
    onTabChange(next);
    onFocusFace?.(next === 'face');
  };

  return (
    <View style={styles.root}>
      <Segmented<PanelTab>
        value={tab}
        onChange={change}
        options={[
          { value: 'body', label: t('avatarCreator.ui.chooseBody') },
          { value: 'face', label: t('avatarCreator.ui.chooseFace') },
          { value: 'clothes', label: t('avatarCreator.ui.chooseClothes') },
          { value: 'animation', label: t('avatarCreator.ui.chooseAnimation') },
        ]}
      />

      {tab === 'body' ? (
        <View style={styles.root}>
          <Segmented<Sex>
            accessibilityLabel={t('avatarCreator.ui.chooseBody')}
            options={SEXES.map((sex) => ({ value: sex, label: sexLabel(sex) }))}
            value={config.sex}
            onChange={(sex) => {
              onFocusFace?.(false);
              // garments and face models are made for one body: none follows to the other one
              if (sex !== config.sex) onChange(withSex(config, sex));
            }}
          />
          <TextField label={t('avatarCreator.ui.nameLabel')} placeholder={t('avatarCreator.ui.namePlaceholder')} value={name} onChangeText={onNameChange} maxLength={40} />
          <Text variant="caption" tone="secondary">
            {t('avatarCreator.ui.heightCm', { cm: AVATAR_HEIGHT_CM[config.sex], note: t('avatarCreator.ui.fixedNote') })}
          </Text>
          {characterExtra}
        </View>
      ) : null}

      {tab === 'face' ? <FacePanel config={config} onChange={onChange} onFocusFace={() => onFocusFace?.(true)} /> : null}

      {tab === 'clothes' ? (
        <View style={styles.root}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {[...CLOTH_SLOTS.map((s) => ({ id: s as ClothTab, label: clothSlotLabel(s) })), { id: 'wings' as ClothTab, label: t('avatarCreator.ui.chooseWings') }].map((o) => (
              <Chip key={o.id} label={o.label} selected={slot === o.id} onPress={() => { setSlot(o.id); onShoes?.(o.id === 'shoes'); }} />
            ))}
          </ScrollView>
          <View style={styles.tiles}>
            {slot === 'wings'
              ? WINGS.map((w) => <Tile key={w.id} label={wingLabel(w.id)} colour={WING_SWATCHES[w.id] ?? colors.textMuted} selected={config.wings === w.id} onPress={() => pickWings(w.id)} />)
              : clothesFor(config.sex, slot).map((c) => <Tile key={c.id} label={clothLabel(c.id)} colour={CLOTH_SWATCHES[c.id] ?? colors.textMuted} selected={config[slot] === c.id} onPress={() => pickCloth(slot, c.id)} />)}
            <Tile label={t('avatarCreator.ui.clothesNone')} colour={colors.border} selected={slot === 'wings' ? !config.wings : !config[slot]} onPress={() => (slot === 'wings' ? pickWings(null) : pickCloth(slot, null))} />
          </View>
          <Text variant="caption" tone="secondary">
            {slot !== 'wings' && clothesFor(config.sex, slot).length === 0 ? t('avatarCreator.ui.noClothes') : t('avatarCreator.ui.fixedBodyNote')}
          </Text>
          <Text variant="caption" tone="muted">
            {t('avatarCreator.ui.clothesCredit')}
          </Text>
        </View>
      ) : null}

      {tab === 'animation' ? (
        <View style={styles.group}>
          <Text variant="caption" tone="secondary">
            {t('avatarCreator.ui.animationHint')}
          </Text>
          <View style={styles.wrap}>
            {AVATAR_CLIPS.map((clip) => (
              <Chip key={clip} label={clipLabel(clip)} selected={clip === current} onPress={() => pickClip(clip)} />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}
