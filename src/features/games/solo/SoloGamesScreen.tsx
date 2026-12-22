import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Badge, Button, Icon, LookArt, NavBar, Screen, Text } from '@/shared/components';

import { gameLook } from '../games/looks';
import { useSubwayBest } from '../games/subway/store';

const createStyles = (t: Theme) => ({
  intro: { gap: 6 },
  card: { borderRadius: 24, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border, overflow: 'hidden' as const },
  cover: { overflow: 'hidden' as const },
  body: { padding: 18, gap: 14 },
  head: { flexDirection: 'row' as const, alignItems: 'flex-start' as const, justifyContent: 'space-between' as const, gap: 12 },
  headText: { flex: 1, minWidth: 0, gap: 4 },
  best: { alignItems: 'flex-end' as const, gap: 2 },
  note: { flexDirection: 'row' as const, alignItems: 'flex-start' as const, gap: 12, padding: 14, borderRadius: t.radius.lg, backgroundColor: t.colors.infoSoft },
});

/**
 * "Play on your phone": the games that run on this phone alone (no room, no server, no account). Their times never leave the phone
 * and never count for a ranking (RULES.md J.1); the note at the bottom points to the server-judged Subway race instead.
 */
export function SoloGamesScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const { best } = useSubwayBest();

  return (
    <Screen safeTop gap={20}>
      <NavBar right={<Badge label={t('games.local.offline')} tone="live" icon="check-circle" />} />
      <View style={styles.intro}>
        <Text variant="title" accessibilityRole="header">{t('games.local.title')}</Text>
        <Text variant="body" tone="secondary">{t('games.local.intro')}</Text>
      </View>

      <Pressable accessibilityRole="button" accessibilityLabel={t('games.solo.subway.name')} onPress={() => router.push(ROUTES.gameSolo('subway'))} style={styles.card}>
        <View style={[styles.cover, { height: 150 }]}><LookArt look={gameLook('subway')} />
          <Text variant="overline" style={{ position: 'absolute', top: 14, left: 14, color: gameLook('subway')?.colors.onHeaderDim }}>{t('games.local.cover.run')}</Text>
        </View>
        <View style={styles.body}>
          <View style={styles.head}>
            <View style={styles.headText}>
              <Text variant="heading">{t('games.solo.subway.name')}</Text>
              <Text variant="caption" tone="secondary">{t('games.solo.subway.tagline')}</Text>
            </View>
            <View style={styles.best}>
              <Text variant="overline">{t('games.local.best')}</Text>
              {best === null ? (
                <Text variant="body" tone="muted">{t('games.solo.noBest')}</Text>
              ) : (
                <Text variant="heading" tone="accent" style={{ fontVariant: ['tabular-nums'] }}>{formatNumber(best, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
              )}
            </View>
          </View>
          <Button label={t('games.local.play')} fullWidth onPress={() => router.push(ROUTES.gameSolo('subway'))} />
        </View>
      </Pressable>

      <Pressable accessibilityRole="button" accessibilityLabel={t('games.racing.name')} onPress={() => router.push(ROUTES.gameSolo('racing'))} style={styles.card}>
        <View style={[styles.cover, { height: 130 }]}><LookArt look={gameLook('racing')} />
          <Text variant="overline" style={{ position: 'absolute', top: 14, left: 14, color: gameLook('racing')?.colors.onHeader }}>{t('games.local.cover.practice')}</Text>
        </View>
        <View style={styles.body}>
          <View style={styles.headText}>
            <Text variant="heading">{t('games.racing.name')}</Text>
            <Text variant="caption" tone="secondary">{t('games.local.racingText')}</Text>
          </View>
          <Button label={t('games.local.practiceStart')} variant="secondary" fullWidth onPress={() => router.push(ROUTES.gameSolo('racing'))} />
        </View>
      </Pressable>

      <Pressable accessibilityRole="button" accessibilityLabel={t('games.local.noRanking')} onPress={() => router.push(ROUTES.gameNew('subway'))} style={styles.note}>
        <Icon name="people" size={22} color={colors.info} />
        <Text variant="caption" tone="secondary" style={{ flex: 1 }}>{t('games.local.noRanking')}</Text>
      </Pressable>
    </Screen>
  );
}
