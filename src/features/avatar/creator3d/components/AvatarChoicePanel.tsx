import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Chip, Icon, Text } from '@/shared/components';

import { avatarClip } from '../engine/animations';
import { clothesFor, withoutClothes } from '../engine/clothes';
import { AVATAR_HEIGHT_CM } from '../engine/config';
import { AVATAR_CLIPS, CLOTH_SLOTS, SEXES, type AvatarClipId, type AvatarCreatorConfig, type ClothId, type ClothSlot, type Sex } from '../engine/types';
import { clipLabel, clothLabel, clothSlotLabel, sexLabel } from '../labels';

import { FacePanel } from './FacePanel';

const createStyles = (t: Theme) => ({
  root: { gap: t.spacing.lg },
  group: { gap: t.spacing.sm },
  cards: { flexDirection: 'row' as const, gap: t.spacing.md },
  card: {
    flex: 1,
    minHeight: 88,
    borderRadius: t.radius.lg,
    borderWidth: 2,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surfaceSecondary,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: t.spacing.xs,
    padding: t.spacing.md,
  },
  cardOn: { borderColor: t.colors.primary },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
});

interface Props {
  config: AvatarCreatorConfig;
  onChange: (next: AvatarCreatorConfig) => void;
  /** The creator shows the face up close (`true`) while the face is being set, the whole body otherwise. */
  onFocusFace?: (on: boolean) => void;
}

/**
 * The creator's whole panel: pick the man or the woman, the face (eyes, brows, mouth, shape, colours), the clothes (only garments
 * made for that body are offered) and the animation that plays on the profile page.
 */
export function AvatarChoicePanel({ config, onChange, onFocusFace }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const current = avatarClip(config);

  // only the slots that have a garment for this body are offered
  const slots = CLOTH_SLOTS.map((slot) => ({ slot, clothes: clothesFor(config.sex, slot) })).filter((s) => s.clothes.length > 0);

  const pickSex = (sex: Sex) => {
    onFocusFace?.(false);
    if (sex === config.sex) return;
    // a garment is made for one body: none follows to the other one
    onChange({ ...withoutClothes(config), sex });
  };
  const pickCloth = (slot: ClothSlot, id: ClothId | null) => {
    onFocusFace?.(false);
    const next: AvatarCreatorConfig = { ...config };
    if (id === null) delete next[slot];
    else next[slot] = id;
    onChange(next);
  };
  const pickClip = (animation: AvatarClipId) => {
    onFocusFace?.(false);
    onChange({ ...config, animation });
  };

  return (
    <View style={styles.root}>
      <View style={styles.group}>
        <Text variant="captionStrong" tone="secondary">
          {t('avatarCreator.ui.chooseBody')}
        </Text>
        <View style={styles.cards} accessibilityRole="radiogroup">
          {SEXES.map((sex) => (
            <Pressable
              key={sex}
              accessibilityRole="radio"
              accessibilityState={{ selected: sex === config.sex }}
              onPress={() => pickSex(sex)}
              style={[styles.card, sex === config.sex && styles.cardOn]}
            >
              <Icon name={sex === 'male' ? 'male-outline' : 'female-outline'} tone={sex === config.sex ? 'accent' : 'secondary'} />
              <Text variant="bodyStrong">{sexLabel(sex)}</Text>
              <Text variant="caption" tone="secondary">
                {AVATAR_HEIGHT_CM[sex]} cm
              </Text>
            </Pressable>
          ))}
        </View>
        <Text variant="caption" tone="muted">
          {t('avatarCreator.ui.fixedNote')}
        </Text>
      </View>
      <FacePanel config={config} onChange={onChange} onFocusFace={() => onFocusFace?.(true)} />
      <View style={styles.group}>
        <Text variant="captionStrong" tone="secondary">
          {t('avatarCreator.ui.chooseClothes')}
        </Text>
        {slots.length === 0 ? (
          <Text variant="caption" tone="muted">
            {t('avatarCreator.ui.noClothes')}
          </Text>
        ) : (
          slots.map(({ slot, clothes }) => (
            <View key={slot} style={styles.group}>
              <Text variant="caption" tone="secondary">
                {clothSlotLabel(slot)}
              </Text>
              <View style={styles.chips}>
                <Chip label={t('avatarCreator.ui.clothesNone')} selected={!config[slot]} onPress={() => pickCloth(slot, null)} />
                {clothes.map((c) => (
                  <Chip key={c.id} label={clothLabel(c.id)} selected={config[slot] === c.id} onPress={() => pickCloth(slot, c.id)} />
                ))}
              </View>
            </View>
          ))
        )}
      </View>
      <View style={styles.group}>
        <Text variant="captionStrong" tone="secondary">
          {t('avatarCreator.ui.chooseAnimation')}
        </Text>
        <Text variant="caption" tone="muted">
          {t('avatarCreator.ui.animationHint')}
        </Text>
        <View style={styles.chips}>
          {AVATAR_CLIPS.map((clip) => (
            <Chip key={clip} label={clipLabel(clip)} selected={clip === current} onPress={() => pickClip(clip)} />
          ))}
        </View>
      </View>
    </View>
  );
}
