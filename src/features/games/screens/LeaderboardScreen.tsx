import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Chip, ListGroup, ListRow, LoadingState, Notice, Screen, Segmented, Text, Toggle } from '@/shared/components';

import { BoardList } from '../components/Boards';
import type { LeaderboardPeriod, LeaderboardScope } from '../engine/types';
import { useLeaderboard } from '../hooks/gameQueries';
import { gameName, personName } from '../labels';

const createStyles = (t: Theme) => ({
  bleed: { marginHorizontal: -t.layout.screenPadding, flexGrow: 0 },
  chips: { paddingHorizontal: t.layout.screenPadding, gap: 8 },
});

const BOARDS = ['trivia', 'word_chain', 'memory', 'okey'] as const;

/** Leaderboard computed by the server from `game_results` only (scores no client can write). Okey ranks by wins. */
export function LeaderboardScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const params = useLocalSearchParams<{ game?: string }>();
  const [gameId, setGameId] = useState<string>(params.game || 'trivia');
  const [period, setPeriod] = useState<LeaderboardPeriod>('week');
  const [scope, setScope] = useState<LeaderboardScope>('global');
  const query = useLeaderboard(gameId, period, scope);
  const boards: string[] = BOARDS.includes(gameId as (typeof BOARDS)[number]) ? [...BOARDS] : [...BOARDS, gameId];
  const rows = query.data ?? [];

  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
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
        {boards.map((id) => <Chip key={id} label={id === 'okey' ? t('okey.title') : gameName(id)} selected={gameId === id} onPress={() => setGameId(id)} />)}
      </ScrollView>
      {query.isPending ? <LoadingState layout="list" /> : null}
      {query.isError ? <Notice tone="error" message={query.error.message} /> : null}
      {query.isSuccess && rows.length === 0 ? <Text variant="body" tone="secondary">{t('games.leaderboard.empty')}</Text> : null}
      <BoardList rows={rows.map((r) => ({ userId: r.userId, rank: r.rank, name: personName(r.user), avatarUrl: r.user?.avatarUrl ?? null, isMe: r.isMe, value: formatNumber(gameId === 'okey' ? r.wins : r.totalScore) }))} />
      <ListGroup>
        <ListRow
          icon="people"
          title={t('games.leaderboard.friendsOnly')}
          trailing={<Toggle value={scope === 'friends'} onValueChange={(on) => setScope(on ? 'friends' : 'global')} accessibilityLabel={t('games.leaderboard.friendsOnly')} />}
        />
      </ListGroup>
      <Text variant="caption" tone="muted">{gameId === 'okey' ? t('games.leaderboard.okeyNote') : t('games.leaderboard.note')}</Text>
    </Screen>
  );
}
