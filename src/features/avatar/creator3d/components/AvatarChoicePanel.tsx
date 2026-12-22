import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Chip, Segmented, Tabs, Text, TextField } from '@/shared/components';

import { avatarClip } from '../engine/animations';
import { clothesFor, putOn, withoutClothes } from '../engine/clothes';
import { costumesFor, isWearing, wearCostume, type CostumeDef } from '../engine/costumes';
import { WINGS } from '../engine/wings';
import { AVATAR_HEIGHT_CM } from '../engine/config';
import { AVATAR_CLIPS, CLOTH_SLOTS, SEXES, type AvatarClipId, type AvatarCreatorConfig, type ClothId, type ClothSlot, type Sex, type WingId } from '../engine/types';
import { clipLabel, clothLabel, clothSlotLabel, costumeLabel, sexLabel, wingLabel } from '../labels';

import { FacePanel } from './FacePanel';

const createStyles = (t: Theme) => ({
  root: { gap: t.spacing.lg },
  group: { gap: t.spacing.sm },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
});

type PanelTab = 'body' | 'face' | 'clothes' | 'animation';

interface Props {
  config: AvatarCreatorConfig;
  onChange: (next: AvatarCreatorConfig) => void;
  /** The creator shows the face up close (`true`) while the face is being set, the whole body otherwise. */
  onFocusFace?: (on: boolean) => void;
  name: string;
  onNameChange: (name: string) => void;
}

/** Man / woman switch. A garment is made for one body: none follows to the other one. */
export function SexSwitch({ config, onChange, onFocusFace }: Pick<Props, 'config' | 'onChange' | 'onFocusFace'>) {
  const t = useT();
  return (
    <Segmented<Sex>
      accessibilityLabel={t('avatarCreator.ui.chooseBody')}
      options={SEXES.map((sex) => ({ value: sex, label: sexLabel(sex) }))}
      value={config.sex}
      onChange={(sex) => {
        onFocusFace?.(false);
        if (sex !== config.sex) onChange({ ...withoutClothes(config), sex });
      }}
    />
  );
}

/**
 * The creator's panel below the stage, in four tabs: the character (name, fixed body), the face (eyes, brows, mouth, shape,
 * colours), the clothes (only garments made for that body are offered; the wings, which fit both bodies, are listed after them) and the animation that plays on the profile page.
 */
export function AvatarChoicePanel({ config, onChange, onFocusFace, name, onNameChange }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [tab, setTab] = useState<PanelTab>('face');
  const current = avatarClip(config);

  // only the slots that have a garment for this body are offered
  const slots = CLOTH_SLOTS.map((slot) => ({ slot, clothes: clothesFor(config.sex, slot) })).filter((s) => s.clothes.length > 0);

  const pickCloth = (slot: ClothSlot, id: ClothId | null) => {
    onFocusFace?.(false);
    onChange(putOn(config, slot, id));
  };
  // a costume changes the whole outfit; tapping the worn one takes it off
  const pickCostume = (costume: CostumeDef) => {
    onFocusFace?.(false);
    onChange(isWearing(config, costume) ? withoutClothes(config) : wearCostume(config, costume));
  };
  const costumes = costumesFor(config.sex);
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
    setTab(next);
    onFocusFace?.(next === 'face');
  };

  return (
    <View style={{ gap: 16 }}>
      <View style={{ marginHorizontal: -20 }}>
        <View style={{ paddingHorizontal: 8 }}>
          <Tabs<PanelTab>
            value={tab}
            onChange={change}
            options={[
              { value: 'body', label: t('avatarCreator.ui.chooseBody') },
              { value: 'face', label: t('avatarCreator.ui.chooseFace') },
              { value: 'clothes', label: t('avatarCreator.ui.chooseClothes') },
              { value: 'animation', label: t('avatarCreator.ui.chooseAnimation') },
            ]}
          />
        </View>
      </View>

      {tab === 'body' ? (
        <View style={styles.root}>
          <TextField label={t('avatarCreator.ui.nameLabel')} placeholder={t('avatarCreator.ui.namePlaceholder')} value={name} onChangeText={onNameChange} maxLength={40} />
          <View style={styles.group}>
            <Text variant="captionStrong">{sexLabel(config.sex)}</Text>
            <Text variant="caption" tone="secondary">
              {t('avatarCreator.ui.heightCm', { cm: AVATAR_HEIGHT_CM[config.sex], note: t('avatarCreator.ui.fixedNote') })}
            </Text>
          </View>
        </View>
      ) : null}

      {tab === 'face' ? <FacePanel config={config} onChange={onChange} onFocusFace={() => onFocusFace?.(true)} /> : null}

      {tab === 'clothes' ? (
        <View style={styles.root}>
          <Text variant="caption" tone="secondary">
            {t('avatarCreator.ui.chooseClothes')}
          </Text>
          {costumes.length > 0 ? (
            <View style={styles.group}>
              <Text variant="captionStrong">{t('avatarCreator.ui.chooseCostume')}</Text>
              <Text variant="caption" tone="secondary">
                {t('avatarCreator.ui.costumeHint')}
              </Text>
              <View style={styles.chips}>
                {costumes.map((c) => (
                  <Chip key={c.id} label={costumeLabel(c.id)} selected={isWearing(config, c)} onPress={() => pickCostume(c)} />
                ))}
              </View>
            </View>
          ) : null}
          {slots.length === 0 ? (
            <Text variant="caption" tone="muted">
              {t('avatarCreator.ui.noClothes')}
            </Text>
          ) : (
            slots.map(({ slot, clothes }) => (
              <View key={slot} style={styles.group}>
                <Text variant="captionStrong">{clothSlotLabel(slot)}</Text>
                <View style={styles.chips}>
                  <Chip label={t('avatarCreator.ui.clothesNone')} selected={!config[slot]} onPress={() => pickCloth(slot, null)} />
                  {clothes.map((c) => (
                    <Chip key={c.id} label={clothLabel(c.id)} selected={config[slot] === c.id} onPress={() => pickCloth(slot, c.id)} />
                  ))}
                </View>
              </View>
            ))
          )}
          <View style={styles.group}>
            <Text variant="captionStrong">{t('avatarCreator.ui.chooseWings')}</Text>
            <View style={styles.chips}>
              <Chip label={t('avatarCreator.ui.clothesNone')} selected={!config.wings} onPress={() => pickWings(null)} />
              {WINGS.map((w) => (
                <Chip key={w.id} label={wingLabel(w.id)} selected={config.wings === w.id} onPress={() => pickWings(w.id)} />
              ))}
            </View>
          </View>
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
          <View style={styles.chips}>
            {AVATAR_CLIPS.map((clip) => (
              <Chip key={clip} label={clipLabel(clip)} selected={clip === current} onPress={() => pickClip(clip)} />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}
