import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Chip, EmptyState, IconButton, LoadingState, Notice, Screen, Segmented, Text } from '@/shared/components';

import { BoardList } from '../components/Boards';
import type { LeaderboardPeriod, LeaderboardScope } from '../engine/types';
import { useLeaderboard } from '../hooks/gameQueries';
import { useOffered } from '../hooks/offered';
import { gameName, personName } from '../labels';

const createStyles = (t: Theme) => ({
  bleed: { marginHorizontal: -t.layout.screenPadding, flexGrow: 0 },
  chips: { paddingHorizontal: t.layout.screenPadding, gap: 8 },
});

const BOARDS: readonly { id: string }[] = [{ id: 'trivia' }, { id: 'word_chain' }, { id: 'memory' }, { id: 'okey' }];

/** Leaderboard computed by the server from `game_results` only (scores no client can write). Okey ranks by wins. */
export function LeaderboardScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const params = useLocalSearchParams<{ game?: string }>();
  const open = useOffered(BOARDS).map((b) => b.id);
  const [gameId, setGameId] = useState<string>(params.game || open[0] || 'trivia');
  const [period, setPeriod] = useState<LeaderboardPeriod>('week');
  const [scope, setScope] = useState<LeaderboardScope>('global');
  const query = useLeaderboard(gameId, period, scope);
  const boards: string[] = open.includes(gameId) ? open : [...open, gameId];
  const rows = query.data ?? [];

  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <IconButton icon="people" variant={scope === 'friends' ? 'solid' : 'outline'} label={t('games.leaderboard.friendsOnly')} onPress={() => setScope(scope === 'friends' ? 'global' : 'friends')} />
          ),
        }}
      />
      <Segmented<LeaderboardPeriod>
        value={period}
        onChange={setPeriod}
        options={[
          { value: 'week', label: t('games.leaderboard.week') },
          { value: 'month', label: t('games.leaderboard.month') },
          { value: 'all', label: t('games.leaderboard.all') },
        ]}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
        {boards.map((id) => <Chip key={id} label={id === 'word_chain' ? t('games.leaderboard.wordShort') : gameName(id)} selected={gameId === id} onPress={() => setGameId(id)} />)}
      </ScrollView>
      {query.isPending ? <LoadingState layout="list" /> : null}
      {query.isError ? <Notice tone="error" message={query.error.message} /> : null}
      {query.isSuccess && rows.length === 0 ? <EmptyState icon="podium-outline" title={t('games.leaderboard.empty')} /> : null}
      <BoardList rows={rows.map((r) => ({ userId: r.userId, rank: r.rank, name: personName(r.user), avatarUrl: r.user?.avatarUrl ?? null, isMe: r.isMe, value: formatNumber(gameId === 'okey' ? r.wins : r.totalScore) }))} />
      {gameId === 'okey' ? <Text variant="caption" tone="muted">{t('games.leaderboard.okeyNote')}</Text> : null}
    </Screen>
  );
}
