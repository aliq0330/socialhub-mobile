import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 14, padding: 16, borderRadius: t.radius.xl, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border },
  tile: { width: 48, height: 48, borderRadius: t.radius.lg, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primarySoft },
  text: { flex: 1, minWidth: 0, gap: 2 },
});

/** The games home's door to the "play on your phone" page: solo games that need no connection and no account. */
export function PhoneGamesEntry() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('games.home.phoneTitle')} onPress={() => router.push(ROUTES.gamesSolo)} style={({ pressed }) => [styles.row, pressed && { opacity: 0.88 }]}>
      <View style={styles.tile}>
        <Icon name="phone-portrait-outline" size={24} color={colors.primary} />
      </View>
      <View style={styles.text}>
        <Text variant="subheading" numberOfLines={1}>{t('games.home.phoneTitle')}</Text>
        <Text variant="caption" tone="secondary" numberOfLines={2}>{t('games.home.phoneHint')}</Text>
      </View>
      <Icon name="chevron-right" size={20} color={colors.textMuted} />
    </Pressable>
  );
}
