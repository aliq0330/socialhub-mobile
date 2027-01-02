import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Chip, EmptyState, IconButton, LoadingState, Notice, Screen, Segmented, Text } from '@/shared/components';

import { BoardList } from '../components/Boards';
import { notChatOnly } from '../chat/engine/kinds';
import { isScoreBoard, RANKED_GAMES } from '../engine/shelves';
import type { LeaderboardPeriod, LeaderboardScope } from '../engine/types';
import { useLeaderboard } from '../hooks/gameQueries';
import { useOffered } from '../hooks/offered';
import { gameName, personName } from '../labels';

const createStyles = (t: Theme) => ({
  bleed: { marginHorizontal: -t.layout.screenPadding, flexGrow: 0 },
  chips: { paddingHorizontal: t.layout.screenPadding, gap: 8 },
});

const BOARDS = RANKED_GAMES.filter(notChatOnly);

/** Leaderboard of every game, computed by the server from finished matches only (nothing a client can write): by points or by wins. The races open their own, by time. */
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

  const pick = (id: string) => {
    if (id === 'racing') router.push(ROUTES.racingLeaderboard());
    else if (id === 'subway') router.push(ROUTES.subwayLeaderboard());
    else setGameId(id);
  };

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
        {boards.map((id) => <Chip key={id} label={id === 'word_chain' ? t('games.leaderboard.wordShort') : gameName(id)} selected={gameId === id} onPress={() => pick(id)} />)}
      </ScrollView>
      {query.isPending ? <LoadingState layout="list" /> : null}
      {query.isError ? <Notice tone="error" message={query.error.message} /> : null}
      {query.isSuccess && rows.length === 0 ? <EmptyState icon="podium-outline" title={t('games.leaderboard.empty')} /> : null}
      <BoardList rows={rows.map((r) => ({ userId: r.userId, rank: r.rank, name: personName(r.user), avatarUrl: r.user?.avatarUrl ?? null, isMe: r.isMe, value: formatNumber(isScoreBoard(gameId) ? r.totalScore : r.wins) }))} />
      {isScoreBoard(gameId) ? null : <Text variant="caption" tone="muted">{t('games.leaderboard.winsNote')}</Text>}
    </Screen>
  );
}
