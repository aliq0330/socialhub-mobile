import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { ROUTES } from '@/core/config';
import { useContributions } from '@/core/modules';
import { useStyles, type Theme } from '@/core/theme';
import { Icon, Screen } from '@/shared/components';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  settingsButton: {
    width: t.layout.minTouchTarget,
    height: t.layout.minTouchTarget,
    borderRadius: t.radius.pill,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
});

/**
 * The Profile tab is a shell: modules fill it through the `profileSections` slot.
 * The account module contributes the profile card (order 0), avatar and rewards follow.
 */
export function ProfileScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const sections = useContributions('profileSections');

  return (
    <Screen
      safeTop
      title={t('common.shared.profile')}
      headerRight={
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.shared.openSettings')} onPress={() => router.push(ROUTES.settings)} style={styles.settingsButton}>
          <Icon name="settings-outline" size={22} />
        </Pressable>
      }
    >
      {sections.map(({ id, component: Section }) => (
        <Section key={id} />
      ))}
    </Screen>
  );
}
