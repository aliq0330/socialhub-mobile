import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Button, Card, EmptyState, ErrorState, ListItem, LoadingState, Screen, SectionHeader, Text } from '@/shared/components';

import { AchievementList } from '../components/AchievementList';
import { DailyLoginCard } from '../components/DailyLoginCard';
import { LevelCard } from '../components/LevelCard';
import { MissionList } from '../components/MissionList';
import { useEconomyLabels } from '../components/economyLabels';
import { useEconomyMe, useEconomyUser, useSeason } from '../hooks/useEconomy';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.lg },
  wallet: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, gap: t.spacing.md },
  actions: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
});

/** The rewards hub: wallet, global level, daily login, missions, careers of every game, achievements, and the way to the store, boards, gifts and showcase. */
export function RewardsCenterScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const labels = useEconomyLabels();
  const { live } = useEconomyUser();
  const me = useEconomyMe();
  const season = useSeason('global');

  if (!live) return <Screen><EmptyState icon="log-in-outline" title={t('rewards.economy.signInTitle')} description={t('rewards.economy.signInHint')} /></Screen>;
  if (me.isPending) return <Screen><LoadingState layout="list" count={3} /></Screen>;
  if (me.isError || !me.data) return <Screen><ErrorState message={me.error?.message} onRetry={() => void me.refetch()} /></Screen>;
  const d = me.data;

  return (
    <Screen refreshing={me.isRefetching} onRefresh={() => void me.refetch()}>
      <View style={styles.gap}>
        <Card>
          <View style={styles.wallet}>
            <View>
              <Text variant="overline" tone="secondary">{t('rewards.wallet.title')}</Text>
              <Text variant="title">{t('rewards.rewardsSection.coins', { coins: formatNumber(d.wallet.balance) })}</Text>
            </View>
            <Button compact variant="secondary" label={t('rewards.wallet.history')} icon="receipt-outline" onPress={() => router.push(ROUTES.rewardsWallet as never)} />
          </View>
        </Card>
        <LevelCard
          title={t('rewards.center.globalLevel')}
          level={d.global.level}
          xp={d.global.xp}
          levelXp={d.global.levelXp}
          nextLevelXp={d.global.nextLevelXp}
          right={d.global.streakDays > 0 ? <Badge label={t('rewards.rewardsSection.dayStreak', { streakDays: d.global.streakDays })} tone="warning" icon="flame" /> : undefined}
        />
        {season.data?.season ? (
          <Card style={{ gap: 4 }}>
            <Text variant="subheading">{t('rewards.season.title', { number: season.data.season.number })}</Text>
            <Text variant="caption" tone="secondary">{t('rewards.season.progress', { xp: formatNumber(season.data.me.xp), rank: season.data.me.rank ?? '–' })}</Text>
            <Text variant="caption" tone="muted">{t('rewards.season.keepItems')}</Text>
          </Card>
        ) : null}
        <View style={styles.actions}>
          <Button compact variant="secondary" label={t('rewards.leaderboard.title')} icon="podium-outline" onPress={() => router.push(ROUTES.rewardsLeaderboard('global') as never)} />
          <Button compact variant="secondary" label={t('rewards.center.globalStore')} icon="storefront-outline" onPress={() => router.push(ROUTES.rewardsItems('global') as never)} />
          <Button compact variant="secondary" label={d.giftsUnseen > 0 ? t('rewards.gifts.titleNew', { count: d.giftsUnseen }) : t('rewards.gifts.title')} icon="gift-outline" onPress={() => router.push(ROUTES.rewardsGifts as never)} />
          <Button compact variant="secondary" label={t('rewards.showcase.title')} icon="images-outline" onPress={() => router.push(ROUTES.rewardsShowcase as never)} />
        </View>
        <View>
          <SectionHeader title={t('rewards.login.title')} />
          <DailyLoginCard />
        </View>
        <View>
          <SectionHeader title={t('rewards.missions.title')} subtitle={d.missionsReady > 0 ? t('rewards.missions.ready', { count: d.missionsReady }) : undefined} />
          <MissionList scope="global" />
        </View>
        <View>
          <SectionHeader title={t('rewards.center.careers')} subtitle={t('rewards.center.careersHint')} />
          <Card>
            {d.games.map((g) => {
              const c = d.careers.find((x) => x.gameId === g);
              return (
                <ListItem
                  key={g}
                  title={labels.scope(g)}
                  subtitle={c ? t('rewards.center.careerLine', { games: c.games, wins: c.wins }) : t('rewards.center.notPlayed')}
                  trailing={<Badge label={t('rewards.economy.levelValue', { level: c?.level ?? 1 })} tone={c ? 'primary' : 'neutral'} />}
                  onPress={() => router.push(ROUTES.rewardsGame(g) as never)}
                />
              );
            })}
          </Card>
        </View>
        <View>
          <SectionHeader title={t('rewards.rewardsSection.achievements')} />
          <AchievementList scope="global" />
        </View>
      </View>
    </Screen>
  );
}
