import { useState } from 'react';
import { ScrollView } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useMyProfile } from '@/features/account/public';
import { BoardList, type BoardRow } from '@/features/games/public';
import { Button, Chip, EmptyState, ErrorState, LoadingState, Screen, Segmented, Text } from '@/shared/components';

import { useEconomyLabels } from '../components/economyLabels';
import { useEconomyMe, useEconomyUser, useLeaderboard } from '../hooks/useEconomy';
import type { BoardKind, BoardPeriod } from '../types/economy';

const styles = { bleed: { marginHorizontal: -16, flexGrow: 0 }, chips: { paddingHorizontal: 16, gap: 8 } } as const;

/**
 * Leaderboards: general XP and coins earned by playing, and per game XP / wins; all time, this week or this season. Spending,
 * gifts and admin changes cannot move a rank (the server ranks gameplay numbers only). Pages of 25.
 */
export function LeaderboardScreen({ initialScope }: { initialScope?: string }) {
  const t = useT();
  const labels = useEconomyLabels();
  const { user, live } = useEconomyUser();
  const profile = useMyProfile().data;
  const me = useEconomyMe();
  const [scope, setScope] = useState(initialScope && initialScope.length > 0 ? initialScope : 'global');
  const [board, setBoard] = useState<BoardKind>('xp');
  const [period, setPeriod] = useState<BoardPeriod>('all');

  const scopes = ['global', ...(me.data?.games ?? [])];
  // There is no general wins board; coins only exist generally.
  const boards: BoardKind[] = scope === 'global' ? ['xp', 'coins'] : ['xp', 'wins'];
  const effective = boards.includes(board) ? board : 'xp';
  const q = useLeaderboard(scope, effective, period);

  if (!live) return <Screen><EmptyState icon="log-in-outline" title={t('rewards.economy.signInTitle')} description={t('rewards.economy.signInHint')} /></Screen>;

  const entries = q.data?.pages.flatMap((p) => p.entries) ?? [];
  const mine = q.data?.pages[0]?.me ?? null;
  const rows: BoardRow[] = entries.map((e) => ({
    userId: e.user.id,
    rank: e.rank,
    name: e.user.displayName ?? e.user.username,
    avatarUrl: e.user.avatarUrl,
    isMe: e.user.id === user,
    value: formatNumber(e.value),
  }));
  // My own line stays visible even when I am below the loaded pages.
  if (mine && user && !rows.some((r) => r.isMe)) {
    rows.push({ userId: user, rank: mine.rank, name: profile?.displayName ?? profile?.username ?? '', avatarUrl: profile?.avatarUrl ?? null, isMe: true, value: formatNumber(mine.value) });
  }

  return (
    <Screen gap={12} refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => void q.refetch()}>
      <Segmented<BoardKind> value={effective} onChange={setBoard} options={boards.map((b) => ({ value: b, label: t(`rewards.leaderboard.board.${b}`) }))} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
        {scopes.map((s) => <Chip key={s} label={s === 'global' ? t('rewards.leaderboard.global') : labels.scope(s)} selected={scope === s} onPress={() => { setScope(s); setBoard('xp'); }} />)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
        {(['all', 'week', 'season'] as const).map((p) => <Chip key={p} label={t(`rewards.leaderboard.period.${p}`)} selected={period === p} icon="clock" onPress={() => setPeriod(p)} />)}
      </ScrollView>
      {q.isPending ? <LoadingState layout="list" count={5} /> : null}
      {q.isError ? <ErrorState message={q.error.message} onRetry={() => void q.refetch()} /> : null}
      {q.data && rows.length === 0 ? <EmptyState icon="podium-outline" title={t('rewards.leaderboard.empty')} description={t('rewards.leaderboard.emptyHint')} /> : null}
      <BoardList rows={rows} />
      {q.hasNextPage ? <Button label={t('rewards.leaderboard.more')} variant="secondary" loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} /> : null}
      <Text variant="caption" tone="muted">{effective === 'coins' ? t('rewards.leaderboard.coinsHint') : t('rewards.leaderboard.hint')}</Text>
    </Screen>
  );
}
