import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';

import { formatNumber, formatRelative, useT, useTDynamic } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Badge, Button, Card, ErrorState, Icon, SectionHeader, Skeleton, Text, type IconName } from '@/shared/components';

import { summaryProgress } from '../engine/mappers';
import { useRewardsSummary } from '../hooks/useRewards';
import type { RecentReward, RewardsSummary } from '../types';

import { ProgressBar } from './ProgressBar';
import { RewardPaintShop } from './RewardShop';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.md },
  levelRow: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: t.spacing.md },
  badges: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm, justifyContent: 'flex-end' as const, flexShrink: 1 },
  achievement: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md },
  achievementIcon: {
    width: 44,
    height: 44,
    borderRadius: t.radius.md,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: t.colors.primarySoft,
  },
  achievementBody: { flex: 1, gap: t.spacing.xs },
  recentRow: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, gap: t.spacing.md },
  recentLeft: { flex: 1 },
});

/**
 * My rewards on the profile (SocialHub Racing phase 6): level and XP, coins, streak, counters, achievements, the paint shop and the
 * last rewards. Everything comes from the server (rewards_me); without an account the numbers are a marked demo.
 */
export function RewardsSection() {
  const t = useT();
  const styles = useStyles(createStyles);
  const summary = useRewardsSummary();

  return (
    <View style={styles.gap}>
      <SectionHeader
        title={t('rewards.rewardsSection.rewards')}
        subtitle={summary.data?.demo ? t('rewards.rewardsSection.demoProgress') : t('rewards.rewardsSection.fromRaces')}
      />
      {summary.isPending ? <Card><Skeleton height={96} /></Card> : null}
      {summary.isError ? <Card><ErrorState onRetry={() => void summary.refetch()} /></Card> : null}
      {summary.data ? <RewardsBody s={summary.data} /> : null}
    </View>
  );
}

function RewardsBody({ s }: { s: RewardsSummary }) {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <>
      <Card style={styles.gap}>
        <Text variant="subheading">{t('rewards.center.title')}</Text>
        <Text variant="caption" tone="secondary">{t('rewards.center.profileHint')}</Text>
        <View style={styles.badges}>
          <Button compact label={t('rewards.center.open')} icon="trophy-outline" onPress={() => router.push(ROUTES.rewards as never)} />
          <Button compact variant="secondary" label={t('rewards.economy.garage')} icon="car-sport-outline" onPress={() => router.push(ROUTES.rewardsItems('racing') as never)} />
          <Button compact variant="secondary" label={t('rewards.leaderboard.title')} icon="podium-outline" onPress={() => router.push(ROUTES.rewardsLeaderboard('global') as never)} />
        </View>
      </Card>

      <Card style={styles.gap}>
        <View style={styles.levelRow}>
          <View>
            <Text variant="overline" tone="secondary">{t('rewards.rewardsSection.level')}</Text>
            <Text variant="title">{formatNumber(s.level)}</Text>
          </View>
          <View style={styles.badges}>
            <Badge label={t('rewards.rewardsSection.coins', { coins: formatNumber(s.coins) })} tone="primary" icon="cash-outline" />
            {s.streakDays > 0 ? <Badge label={t('rewards.rewardsSection.dayStreak', { streakDays: s.streakDays })} tone="warning" icon="flame" /> : null}
          </View>
        </View>
        <ProgressBar value={summaryProgress(s)} />
        <Text variant="caption" tone="secondary">
          {s.nextLevelXp === null
            ? t('rewards.rewardsSection.maxLevel', { xp: formatNumber(s.xp) })
            : t('rewards.rewardsSection.xpToLevel', { xp: formatNumber(s.xp), next: formatNumber(s.nextLevelXp), level: s.level + 1 })}
        </Text>
        <Text variant="caption" tone="secondary">
          {t('rewards.rewardsSection.counters', { races: formatNumber(s.races), wins: formatNumber(s.wins), podiums: formatNumber(s.podiums) })}
        </Text>
        <Text variant="caption" tone="secondary">{t('rewards.rewardsSection.gameCounters', { games: formatNumber(s.games), wins: formatNumber(s.gameWins) })}</Text>
        <Text variant="caption" tone="muted">{t('rewards.rewardsSection.today', { count: s.racesToday, cap: s.dailyCap })}</Text>
        <Text variant="caption" tone="muted">{t('rewards.rewardsSection.gamesToday', { count: s.gamesToday, cap: s.gameDailyCap })}</Text>
        {s.races === 0 && s.games === 0 && !s.demo ? <Text variant="caption" tone="muted">{t('rewards.rewardsSection.earnByRacing')}</Text> : null}
      </Card>

      <Card style={styles.gap}>
        <Text variant="subheading">{t('rewards.rewardsSection.achievements')}</Text>
        {s.achievements.map((a) => {
          const done = a.progress >= a.goal;
          return (
            <View key={a.id} style={styles.achievement}>
              <View style={styles.achievementIcon}>
                <Icon name={a.icon as IconName} size={22} color={done ? colors.primary : colors.textSecondary} />
              </View>
              <View style={styles.achievementBody}>
                <Text variant="bodyStrong">{td(`rewards.achievements.${a.id}.title`)}</Text>
                <Text variant="caption" tone="secondary">
                  {t('rewards.rewardsSection.achievementProgress', {
                    description: td(`rewards.achievements.${a.id}.description`),
                    progress: Math.min(a.progress, a.goal),
                    goal: a.goal,
                  })}
                </Text>
                <ProgressBar value={a.progress / a.goal} height={6} />
              </View>
            </View>
          );
        })}
      </Card>

      <Card style={styles.gap}>
        <Text variant="subheading">{t('rewards.shop.title')}</Text>
        <Text variant="caption" tone="secondary">{t('rewards.shop.hint')}</Text>
        <RewardPaintShop summary={s} />
      </Card>

      {s.recent.length > 0 ? (
        <Card style={styles.gap}>
          <Text variant="subheading">{t('rewards.recent.title')}</Text>
          {s.recent.map((r, i) => <RecentRow key={`${r.createdAt}-${i}`} r={r} />)}
        </Card>
      ) : null}
    </>
  );
}

function RecentRow({ r }: { r: RecentReward }) {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const what =
    r.source === 'unlock'
      ? t('rewards.recent.unlock', { item: r.itemId ? td(`rewards.items.${r.itemId}`) : '–' })
      : r.source === 'game'
        ? t('rewards.recent.game', { place: r.place ?? r.drivers, players: r.drivers })
        : r.place !== null
          ? t('rewards.recent.race', { place: r.place, drivers: r.drivers })
          : t('rewards.recent.raceOut', { drivers: r.drivers });
  const amount =
    r.source === 'unlock'
      ? t('rewards.recent.spent', { coins: formatNumber(-r.coins) })
      : r.capped
        ? t('rewards.recent.capped')
        : t('rewards.recent.earned', { xp: formatNumber(r.xp), coins: formatNumber(r.coins) });
  return (
    <View style={styles.recentRow}>
      <View style={styles.recentLeft}>
        <Text variant="body" numberOfLines={1}>{what}</Text>
        {r.createdAt ? <Text variant="caption" tone="muted">{formatRelative(r.createdAt)}</Text> : null}
      </View>
      <Text variant="captionStrong" tone="secondary">{amount}</Text>
    </View>
  );
}
