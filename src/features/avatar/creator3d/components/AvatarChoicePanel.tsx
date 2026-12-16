import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Chip, Icon, Text } from '@/shared/components';

import { avatarClip } from '../engine/animations';
import { AVATAR_HEIGHT_CM } from '../engine/config';
import { AVATAR_CLIPS, SEXES, type AvatarClipId, type AvatarCreatorConfig, type Sex } from '../engine/types';
import { clipLabel, sexLabel } from '../labels';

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
}

/** The creator's whole panel: pick the man or the woman, pick the animation that plays on the profile page. */
export function AvatarChoicePanel({ config, onChange }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const current = avatarClip(config);

  const pickSex = (sex: Sex) => {
    if (sex !== config.sex) onChange({ ...config, sex });
  };
  const pickClip = (animation: AvatarClipId) => onChange({ ...config, animation });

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
