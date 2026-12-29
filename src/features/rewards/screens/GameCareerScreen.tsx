import { router } from 'expo-router';
import { View } from 'react-native';

import { isGameOpen, useAppGateStore } from '@/core/appGate';
import { ROUTES } from '@/core/config';
import { formatNumber, formatRelative, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Button, Card, EmptyState, ErrorState, LoadingState, Screen, SectionHeader, Text } from '@/shared/components';

import { AchievementList } from '../components/AchievementList';
import { LevelCard } from '../components/LevelCard';
import { MissionList } from '../components/MissionList';
import { useEconomyLabels } from '../components/economyLabels';
import { useEconomyUser, useGameCareer, useSeason } from '../hooks/useEconomy';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.lg },
  stats: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.md },
  stat: { minWidth: '30%' as const, flexGrow: 1, gap: 2 },
  row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  recent: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, gap: t.spacing.md },
});

function Stat({ label, value }: { label: string; value: string }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.stat}>
      <Text variant="caption" tone="secondary">{label}</Text>
      <Text variant="subheading">{value}</Text>
    </View>
  );
}

/** One game's career: level, XP to the next level, wins, win rate, best score, today's and this week's progress, rank, rewards, missions, achievements. */
export function GameCareerScreen({ gameId }: { gameId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const labels = useEconomyLabels();
  const { live } = useEconomyUser();
  const q = useGameCareer(gameId);
  const season = useSeason(gameId);
  const name = labels.scope(gameId);
  const open = useAppGateStore((g) => isGameOpen(g.config, gameId));

  if (!live) return <Screen><EmptyState icon="log-in-outline" title={t('rewards.economy.signInTitle')} description={t('rewards.economy.signInHint')} /></Screen>;
  if (q.isPending) return <Screen><LoadingState layout="list" count={3} /></Screen>;
  if (q.isError || !q.data) return <Screen><ErrorState message={q.error?.message} onRetry={() => void q.refetch()} /></Screen>;
  const c = q.data;
  const p = c.progress;
  const s = season.data;

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <View style={styles.gap}>
        <Text variant="title">{t('rewards.career.title', { game: name })}</Text>
        {!c.rewarded ? <Text variant="caption" tone="secondary">{t('rewards.career.notRewarded')}</Text> : null}
        <LevelCard
          title={t('rewards.career.level')}
          level={p.level}
          xp={p.xp}
          levelXp={p.levelXp}
          nextLevelXp={p.nextLevelXp}
          right={c.rank ? <Badge label={t('rewards.career.rank', { rank: c.rank })} tone="primary" icon="podium-outline" /> : undefined}
        />
        <Card>
          <View style={styles.stats}>
            <Stat label={t('rewards.career.games')} value={formatNumber(p.games)} />
            <Stat label={t('rewards.career.wins')} value={formatNumber(p.wins)} />
            <Stat label={t('rewards.career.winRate')} value={t('rewards.career.percent', { value: p.winRate })} />
            <Stat label={t('rewards.career.podiums')} value={formatNumber(p.podiums)} />
            <Stat label={t('rewards.career.bestScore')} value={p.bestScore === null ? '–' : formatNumber(p.bestScore)} />
            <Stat label={t('rewards.career.bestStreak')} value={formatNumber(p.bestWinStreak)} />
          </View>
        </Card>
        <Card style={{ gap: 6 }}>
          <Text variant="subheading">{t('rewards.career.progress')}</Text>
          <Text variant="caption" tone="secondary">
            {c.today.cap === null
              ? t('rewards.career.todayNoCap', { games: c.today.games, xp: formatNumber(c.today.xp), coins: formatNumber(c.today.coins) })
              : t('rewards.career.today', { games: c.today.games, cap: c.today.cap, xp: formatNumber(c.today.xp), coins: formatNumber(c.today.coins) })}
          </Text>
          <Text variant="caption" tone="secondary">{t('rewards.career.week', { games: c.week.games, wins: c.week.wins, xp: formatNumber(c.week.xp) })}</Text>
          {s?.season ? <Text variant="caption" tone="secondary">{t('rewards.career.season', { number: s.season.number, xp: formatNumber(s.me.xp), rank: s.me.rank ?? '–' })}</Text> : null}
          {c.configVersion !== null ? <Text variant="caption" tone="muted">{t('rewards.career.configVersion', { version: c.configVersion })}</Text> : null}
        </Card>
        <View style={styles.row}>
          <Button label={t('rewards.economy.itemsButton', { owned: c.items.owned, total: c.items.total })} icon="cube-outline" variant="secondary" onPress={() => router.push(ROUTES.gameShop(gameId) as never)} />
          <Button label={t('rewards.leaderboard.title')} icon="podium-outline" variant="secondary" onPress={() => router.push(ROUTES.rewardsLeaderboard(gameId) as never)} />
        </View>
        <View>
          <SectionHeader title={t('rewards.career.recent')} />
          {c.recent.length === 0 ? (
            <Text variant="caption" tone="secondary">{t('rewards.career.noRecent')}</Text>
          ) : (
            <Card style={{ gap: 8 }}>
              {c.recent.map((r, i) => (
                <View key={`${r.createdAt}-${i}`} style={styles.recent}>
                  <View style={{ flex: 1 }}>
                    <Text variant="body">{r.place !== null ? t('rewards.recent.game', { place: r.place, players: r.players }) : t('rewards.recent.raceOut', { drivers: r.players })}</Text>
                    {r.createdAt ? <Text variant="caption" tone="muted">{formatRelative(r.createdAt)}</Text> : null}
                  </View>
                  <Text variant="captionStrong" tone="secondary">{r.capped ? t('rewards.recent.capped') : t('rewards.recent.earned', { xp: formatNumber(r.xp), coins: formatNumber(r.coins) })}</Text>
                </View>
              ))}
            </Card>
          )}
        </View>
        <View>
          <SectionHeader title={t('rewards.missions.title')} />
          {open ? <MissionList scope={gameId} /> : null}
        </View>
        <View>
          <SectionHeader title={t('rewards.rewardsSection.achievements')} />
          <AchievementList scope={gameId} />
        </View>
      </View>
    </Screen>
  );
}
