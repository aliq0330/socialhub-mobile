import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Badge, Button, Card, Chip, EmptyState, ErrorState, ListItem, LoadingState, Screen, Text } from '@/shared/components';

import { useEconomyLabels } from '../components/economyLabels';
import { useEconomyMe, useEconomyUser, useLeaderboard } from '../hooks/useEconomy';
import type { BoardKind, BoardPeriod } from '../types/economy';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.md },
  chips: { flexDirection: 'row' as const, gap: t.spacing.sm, paddingVertical: t.spacing.xs },
});

/**
 * Leaderboards: global XP and coins earned by playing, and per game XP / wins; all time, this week or this season. Spending, gifts and
 * admin changes cannot move a rank (the server ranks gameplay numbers only). Pages of 25.
 */
export function LeaderboardScreen({ initialScope }: { initialScope?: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const labels = useEconomyLabels();
  const { live } = useEconomyUser();
  const me = useEconomyMe();
  const [scope, setScope] = useState(initialScope && initialScope.length > 0 ? initialScope : 'global');
  const [board, setBoard] = useState<BoardKind>('xp');
  const [period, setPeriod] = useState<BoardPeriod>('all');
  const q = useLeaderboard(scope, board, period);

  const scopes = ['global', ...(me.data?.games ?? [])];
  // Global has no wins board; coins only exist globally.
  const boards: BoardKind[] = scope === 'global' ? ['xp', 'coins'] : ['xp', 'wins'];
  const effectiveBoard = boards.includes(board) ? board : 'xp';
  const entries = q.data?.pages.flatMap((p) => p.entries) ?? [];
  const mine = q.data?.pages[0]?.me ?? null;

  if (!live) return <Screen><EmptyState icon="log-in-outline" title={t('rewards.economy.signInTitle')} description={t('rewards.economy.signInHint')} /></Screen>;

  return (
    <Screen refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => void q.refetch()}>
      <View style={styles.gap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {scopes.map((s) => <Chip key={s} label={s === 'global' ? t('rewards.leaderboard.global') : labels.scope(s)} selected={scope === s} onPress={() => { setScope(s); setBoard('xp'); }} />)}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {boards.map((b) => <Chip key={b} label={t(`rewards.leaderboard.board.${b}`)} selected={effectiveBoard === b} onPress={() => setBoard(b)} />)}
          {(['all', 'week', 'season'] as const).map((p) => <Chip key={p} label={t(`rewards.leaderboard.period.${p}`)} selected={period === p} icon="time-outline" onPress={() => setPeriod(p)} />)}
        </ScrollView>
        <Text variant="caption" tone="muted">{effectiveBoard === 'coins' ? t('rewards.leaderboard.coinsHint') : t('rewards.leaderboard.hint')}</Text>
        {mine ? <Badge label={t('rewards.leaderboard.me', { rank: mine.rank, value: formatNumber(mine.value) })} tone="primary" icon="person-outline" /> : null}
        {q.isPending ? <LoadingState layout="list" count={5} /> : null}
        {q.isError ? <ErrorState message={q.error.message} onRetry={() => void q.refetch()} /> : null}
        {q.data && entries.length === 0 ? <EmptyState icon="podium-outline" title={t('rewards.leaderboard.empty')} description={t('rewards.leaderboard.emptyHint')} /> : null}
        {entries.length > 0 ? (
          <Card>
            {entries.map((e) => (
              <ListItem
                key={`${e.rank}-${e.user.id}`}
                title={e.user.displayName ?? e.user.username}
                subtitle={e.level !== null ? t('rewards.economy.levelValue', { level: e.level }) : `@${e.user.username}`}
                leading={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Text variant="bodyStrong" style={{ minWidth: 28 }}>{e.rank}</Text><Avatar name={e.user.displayName ?? e.user.username} uri={e.user.avatarUrl} size={36} /></View>}
                trailing={<Text variant="bodyStrong">{formatNumber(e.value)}</Text>}
              />
            ))}
          </Card>
        ) : null}
        {q.hasNextPage ? <Button label={t('rewards.leaderboard.more')} variant="secondary" loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} /> : null}
      </View>
    </Screen>
  );
}
