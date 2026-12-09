import { View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Badge, Card, ErrorState, Icon, QueryBoundary, SectionHeader, Skeleton, Text, type IconName } from '@/shared/components';

import { useAchievements, useRewardsSummary } from '../hooks/useRewards';

import { ProgressBar } from './ProgressBar';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  levelRow: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const },
  gap: { gap: t.spacing.md },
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
});

export function RewardsSection() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const summary = useRewardsSummary();
  const achievements = useAchievements();

  return (
    <View style={styles.gap}>
      <SectionHeader title={t('rewards.rewardsSection.rewards')} subtitle={t('rewards.rewardsSection.demoProgress')} />
      <Card style={styles.gap}>
        {summary.isPending ? <Skeleton height={56} /> : null}
        {summary.isError ? <ErrorState onRetry={() => void summary.refetch()} /> : null}
        {summary.data ? (
          <>
            <View style={styles.levelRow}>
              <View>
                <Text variant="overline" tone="secondary">
                  {t('rewards.rewardsSection.level')}</Text>
                <Text variant="title">{summary.data.level}</Text>
              </View>
              <Badge label={t('rewards.rewardsSection.dayStreak', { streakDays: summary.data.streakDays })} tone="warning" icon="flame" />
            </View>
            <ProgressBar value={summary.data.xp / summary.data.xpForNextLevel} />
            <Text variant="caption" tone="secondary">
              {t('rewards.rewardsSection.xpToLevel', { xp: summary.data.xp, next: summary.data.xpForNextLevel, level: summary.data.level + 1 })}
            </Text>
          </>
        ) : null}
      </Card>
      <QueryBoundary
        query={achievements}
        loadingLayout="list"
        loadingCount={2}
        emptyTitle={t('rewards.rewardsSection.achievementsYet')}
        emptyDescription={t('rewards.rewardsSection.takePartRoomsGamesEvents')}
        emptyIcon="trophy-outline"
      >
        {(items) => (
          <Card style={styles.gap}>
            {items.map((a) => {
              const done = a.progress >= a.goal;
              return (
                <View key={a.id} style={styles.achievement}>
                  <View style={styles.achievementIcon}>
                    <Icon name={a.icon as IconName} size={22} color={done ? colors.primary : colors.textSecondary} />
                  </View>
                  <View style={styles.achievementBody}>
                    <Text variant="bodyStrong">{a.title}</Text>
                    <Text variant="caption" tone="secondary">
                      {a.description} · {Math.min(a.progress, a.goal)}/{a.goal}
                    </Text>
                    <ProgressBar value={a.progress / a.goal} height={6} />
                  </View>
                </View>
              );
            })}
          </Card>
        )}
      </QueryBoundary>
    </View>
  );
}
