import { Pressable, View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';

import { AVATAR_CATALOG } from '../catalog';
import { StepScreen } from '../components/StepScreen';
import { createDefaultAvatar } from '../domain/avatarLogic';
import { useAvatarEditor } from '../hooks/AvatarEditorContext';
import { AvatarView } from '../rendering/AvatarView';
import { useT } from '@/core/i18n';
import { catalogLabel } from '../domain/catalogText';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, gap: t.spacing.md },
  card: {
    flex: 1,
    alignItems: 'center' as const,
    gap: t.spacing.sm,
    padding: t.spacing.md,
    borderRadius: t.radius.lg,
    backgroundColor: t.colors.surface,
    borderWidth: 2,
    borderColor: t.colors.border,
  },
  on: { borderColor: t.colors.primary, backgroundColor: t.colors.primarySoft },
});

/** Screen 2 of 10: character type. Types come from the catalogue registry, so new ones appear here automatically. */
export function AvatarTypeScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const editor = useAvatarEditor();
  return (
    <StepScreen title={t('avatar.avatarTypeScreen.chooseCharacter')} hint={t('avatar.avatarTypeScreen.everythingElseStillChangedAfterwards')} next="/avatar/body" noStage>
      <View style={styles.row}>
        {AVATAR_CATALOG.characterTypes.map((type) => {
          const selected = editor.config.characterType === type.id;
          return (
            <Pressable
              key={type.id}
              accessibilityRole="button"
              accessibilityLabel={catalogLabel(type.label)}
              accessibilityState={{ selected }}
              onPress={() => editor.changeType(type.id)}
              style={[styles.card, selected ? styles.on : null]}
            >
              <AvatarView config={selected ? editor.config : createDefaultAvatar(type.id)} size={190} label={t('avatar.avatarTypeScreen.characterLabel', { type: catalogLabel(type.label) })} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text variant="subheading">{catalogLabel(type.label)}</Text>
                {selected ? <Icon name="checkmark-circle" tone="accent" /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </StepScreen>
  );
}
