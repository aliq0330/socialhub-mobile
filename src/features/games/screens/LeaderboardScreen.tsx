import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Chip, ListItem, LoadingState, Notice, Screen, Text } from '@/shared/components';

import { GAME_MANIFESTS } from '../engine/catalog';
import type { LeaderboardPeriod, LeaderboardScope } from '../engine/types';
import { useLeaderboard } from '../hooks/gameQueries';
import { gameName, personName } from '../labels';

const createStyles = (t: Theme) => ({ gap: { gap: t.spacing.lg }, chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.xs } });

/** Leaderboard computed by the server from `game_results` only (scores no client can write). */
export function LeaderboardScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const [gameId, setGameId] = useState<string | null>(null);
  const [period, setPeriod] = useState<LeaderboardPeriod>('week');
  const [scope, setScope] = useState<LeaderboardScope>('global');
  const query = useLeaderboard(gameId, period, scope);
  const PERIODS: { v: LeaderboardPeriod; label: string }[] = [
    { v: 'week', label: t('games.leaderboard.week') },
    { v: 'month', label: t('games.leaderboard.month') },
    { v: 'all', label: t('games.leaderboard.all') },
  ];

  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <View style={styles.gap}>
        <View style={styles.chips}>
          <Chip label={t('games.leaderboard.allGames')} selected={gameId === null} onPress={() => setGameId(null)} />
          {GAME_MANIFESTS.map((m) => <Chip key={m.id} label={gameName(m.id)} selected={gameId === m.id} onPress={() => setGameId(m.id)} />)}
        </View>
        <View style={styles.chips}>{PERIODS.map((p) => <Chip key={p.v} label={p.label} selected={period === p.v} onPress={() => setPeriod(p.v)} />)}</View>
        <View style={styles.chips}>
          <Chip label={t('games.leaderboard.global')} icon="globe-outline" selected={scope === 'global'} onPress={() => setScope('global')} />
          <Chip label={t('games.leaderboard.friends')} icon="people-outline" selected={scope === 'friends'} onPress={() => setScope('friends')} />
        </View>
        {query.isPending ? <LoadingState layout="list" /> : null}
        {query.isError ? <Notice tone="error" message={query.error.message} /> : null}
        {query.isSuccess && query.data.length === 0 ? <Text variant="body" tone="secondary">{t('games.leaderboard.empty')}</Text> : null}
        <View>
          {(query.data ?? []).map((r) => (
            <ListItem
              key={r.userId}
              title={`${t('games.results.rank', { rank: r.rank })} ${personName(r.user)}${r.isMe ? ` (${t('games.results.you')})` : ''}`}
              subtitle={t('games.leaderboard.row', { score: r.totalScore, wins: r.wins, games: r.games })}
              leading={<Avatar name={personName(r.user)} uri={r.user?.avatarUrl ?? null} size={40} />}
            />
          ))}
        </View>
        <Text variant="caption" tone="muted">{t('games.leaderboard.note')}</Text>
      </View>
    </Screen>
  );
}
