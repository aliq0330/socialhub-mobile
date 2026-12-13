import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Card, Icon, SectionHeader, Text } from '@/shared/components';

import { useSubwayBest } from '../games/subway/store';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.sm },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md },
  icon: { width: 52, height: 52, borderRadius: t.radius.md, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primarySoft },
  text: { flex: 1, gap: 2 },
});

/** "Play alone": the games that run on this phone only. Shown on the games home in every state, also without an account or a connection. */
export function SoloGamesSection() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { best } = useSubwayBest();
  const open = () => router.push(ROUTES.gameSolo('subway'));
  const openRacing = () => router.push(ROUTES.gameSolo('racing'));
  return (
    <View style={styles.gap}>
      <SectionHeader title={t('games.solo.section')} />
      <Text variant="caption" tone="secondary">{t('games.solo.sectionHint')}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t('games.solo.subway.name')} onPress={open}>
        <Card>
          <View style={styles.row}>
            <View style={styles.icon}>
              <Icon name="train-outline" size={26} tone="accent" />
            </View>
            <View style={styles.text}>
              <Text variant="subheading" numberOfLines={1}>{t('games.solo.subway.name')}</Text>
              <Text variant="caption" tone="secondary" numberOfLines={2}>{t('games.solo.subway.tagline')}</Text>
              <Text variant="caption" tone="accent">{best === null ? t('games.solo.noBest') : t('games.solo.bestLabel', { time: formatNumber(best, { minimumFractionDigits: 3, maximumFractionDigits: 3 }) })}</Text>
            </View>
            <Button label={t('games.solo.play')} compact onPress={open} />
          </View>
        </Card>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t('games.racing.name')} onPress={openRacing}>
        <Card>
          <View style={styles.row}>
            <View style={styles.icon}>
              <Icon name="car-sport-outline" size={26} tone="accent" />
            </View>
            <View style={styles.text}>
              <Text variant="subheading" numberOfLines={1}>{t('games.racing.name')}</Text>
              <Text variant="caption" tone="secondary" numberOfLines={2}>{t('games.racing.tagline')}</Text>
              <Text variant="caption" tone="accent">{t('games.racing.practiceTitle')}</Text>
            </View>
            <Button label={t('games.racing.open')} compact onPress={openRacing} />
          </View>
        </Card>
      </Pressable>
    </View>
  );
}
