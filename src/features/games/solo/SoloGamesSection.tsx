import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { SectionHeader, Text } from '@/shared/components';

import { useSubwayBest } from '../games/subway/store';

const createStyles = (t: Theme) => ({
  grid: { flexDirection: 'row' as const, gap: 12 },
  well: { flex: 1, padding: 14, gap: 8, borderRadius: t.radius.lg, backgroundColor: t.colors.surfaceSecondary },
  wide: { marginTop: 12 },
});

/** "Play alone": the games that run on this phone only. Shown on the games home in every state, also without an account or a connection. */
export function SoloGamesSection() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { best } = useSubwayBest();
  return (
    <View>
      <SectionHeader title={t('games.solo.section')} />
      <View style={styles.grid}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('games.solo.subway.name')} onPress={() => router.push(ROUTES.gameSolo('subway'))} style={styles.well}>
          <Text variant="bodyStrong" numberOfLines={1}>{t('games.solo.subway.name')}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={2}>{best === null ? t('games.solo.noBest') : t('games.solo.bestLabel', { time: formatNumber(best, { minimumFractionDigits: 3, maximumFractionDigits: 3 }) })}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('games.racing.name')} onPress={() => router.push(ROUTES.gameSolo('racing'))} style={styles.well}>
          <Text variant="bodyStrong" numberOfLines={1}>{t('games.racing.name')}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={2}>{t('games.racing.practiceTitle')}</Text>
        </Pressable>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('nightfall.card.title')} onPress={() => router.push(ROUTES.gameSolo('nightfall'))} style={[styles.well, styles.wide]}>
        <Text variant="bodyStrong" numberOfLines={1}>{t('nightfall.card.title')}</Text>
        <Text variant="caption" tone="secondary" numberOfLines={2}>{t('nightfall.card.subtitle')}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t('okey.card.title')} onPress={() => router.push(ROUTES.okey)} style={[styles.well, styles.wide]}>
        <Text variant="bodyStrong" numberOfLines={1}>{t('okey.card.title')}</Text>
        <Text variant="caption" tone="secondary" numberOfLines={2}>{t('okey.card.subtitle')}</Text>
      </Pressable>
    </View>
  );
}
