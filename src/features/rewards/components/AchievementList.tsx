import { View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { EmptyState, ErrorState, Icon, LoadingState, Text, type IconName } from '@/shared/components';

import { useEconomyLabels } from './economyLabels';
import { useAchievementProgress } from '../hooks/useEconomy';

const createStyles = (t: Theme) => ({
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, rowGap: 14 },
  cell: { width: '25%' as const, alignItems: 'center' as const, gap: 6, paddingHorizontal: 5 },
  tile: { width: 62, height: 62, borderRadius: 20, borderWidth: 1, borderColor: t.colors.border, alignItems: 'center' as const, justifyContent: 'center' as const },
});

/** Achievements of one scope (a game or 'global') as a 4-column grid of tiles; unlocked ones are brass, locked ones are wells. Unlocking and its reward are the server's (the first time only). */
export function AchievementList({ scope }: { scope: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const labels = useEconomyLabels();
  const q = useAchievementProgress(scope);
  if (q.isPending) return <LoadingState layout="list" count={2} />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  const list = [...(q.data ?? [])].sort((a, b) => Number(b.unlockedAt !== null) - Number(a.unlockedAt !== null));
  if (list.length === 0) return <EmptyState icon="trophy-outline" title={t('rewards.achievementsList.none')} />;
  return (
    <View style={styles.grid}>
      {list.map((a) => {
        const done = a.unlockedAt !== null;
        const progress = t('rewards.achievementsList.progress', { progress: formatNumber(Math.min(a.progress, a.goal)), goal: formatNumber(a.goal) });
        return (
          <View key={a.id} style={styles.cell} accessible accessibilityLabel={`${labels.achievementTitle(a.id)}. ${done ? t('rewards.achievementsList.unlocked') : progress}`}>
            <View style={[styles.tile, { backgroundColor: done ? colors.primarySoft : colors.surfaceSecondary }]}>
              <Icon name={a.icon as IconName} size={26} color={done ? colors.primaryInk : colors.textMuted} />
            </View>
            <Text variant="caption" numberOfLines={2} style={{ fontSize: 11, lineHeight: 14, textAlign: 'center', color: done ? colors.text : colors.textMuted }}>{labels.achievementTitle(a.id)}</Text>
          </View>
        );
      })}
    </View>
  );
}
