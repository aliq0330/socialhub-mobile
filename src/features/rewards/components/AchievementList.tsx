import { View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Badge, Card, EmptyState, ErrorState, Icon, LoadingState, ProgressBar, Text, type IconName } from '@/shared/components';

import { RARITY_TONE, useEconomyLabels } from './economyLabels';
import { useAchievementProgress } from '../hooks/useEconomy';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.md },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md },
  icon: { width: 44, height: 44, borderRadius: t.radius.md, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primarySoft },
  body: { flex: 1, gap: t.spacing.xs },
});

/** Achievements of one scope (a game or 'global'), unlocked first. Unlocking and its reward are the server's (the first time only). */
export function AchievementList({ scope }: { scope: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const labels = useEconomyLabels();
  const q = useAchievementProgress(scope);
  if (q.isPending) return <LoadingState layout="list" count={2} />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  const list = q.data ?? [];
  if (list.length === 0) return <EmptyState icon="trophy-outline" title={t('rewards.achievementsList.none')} />;
  return (
    <View style={styles.gap}>
      {list.map((a) => {
        const done = a.unlockedAt !== null;
        const desc = labels.achievementDescription(a.id);
        return (
          <Card key={a.id}>
            <View style={styles.row}>
              <View style={styles.icon}><Icon name={a.icon as IconName} size={22} color={done ? colors.primary : colors.textSecondary} /></View>
              <View style={styles.body}>
                <Text variant="bodyStrong">{labels.achievementTitle(a.id)}</Text>
                {desc ? <Text variant="caption" tone="secondary">{desc}</Text> : null}
                <ProgressBar value={Math.min(1, a.progress / a.goal)} height={6} />
                <Text variant="caption" tone="muted">
                  {t('rewards.achievementsList.progress', { progress: formatNumber(Math.min(a.progress, a.goal)), goal: formatNumber(a.goal) })}
                  {a.rewardXp + a.rewardCoins > 0 ? ` · ${t('rewards.missions.reward', { xp: formatNumber(a.rewardXp), coins: formatNumber(a.rewardCoins) })}` : ''}
                </Text>
              </View>
              <Badge label={done ? t('rewards.achievementsList.unlocked') : labels.rarity(a.rarity)} tone={done ? 'primary' : RARITY_TONE[a.rarity]} />
            </View>
          </Card>
        );
      })}
    </View>
  );
}
