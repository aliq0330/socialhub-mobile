import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { GameStatsVisibility } from '@/features/account/public';
import { Avatar, Button, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, Screen, Text } from '@/shared/components';

import { GameThumb } from '../components/Covers';
import { gameName, personName } from '../labels';
import { firstKind, type MatchKind } from './engine';
import { useGameStats } from './hooks';
import { KindTabs, TallyCards, winLine } from './parts';

/** Everything a person played: the sums, then every game, most played first. Without `userId`: mine, with who may see it. */
export function GameStatsScreen({ userId = null }: { userId?: string | null }) {
  const t = useT();
  const q = useGameStats(userId);
  const [chosen, setKind] = useState<MatchKind | null>(null);
  const mine = userId === null;

  if (q.isPending) return <Screen><LoadingState layout="list" count={5} /></Screen>;
  if (q.isError) return <Screen><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></Screen>;
  const s = q.data;
  if (!s) return <Screen scroll={false}><EmptyState icon="chart" title={t('games.stats.soon')} /></Screen>;
  if (s.hidden) return <Screen scroll={false}><EmptyState icon="lock-closed-outline" title={t('games.stats.hidden')} /></Screen>;
  const kind = chosen ?? firstKind(s);
  const tally = s[kind];

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {mine ? null : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar name={personName(s.user)} uri={s.user?.avatarUrl ?? null} userId={userId} size={48} />
          <Text variant="heading" numberOfLines={1} style={{ flex: 1 }}>{personName(s.user)}</Text>
        </View>
      )}
      <KindTabs value={kind} onChange={setKind} />
      {tally.games === 0 ? (
        <EmptyState icon="gamepad" title={t('games.stats.none')} description={mine ? t('games.stats.noneText') : undefined} actionLabel={mine ? t('games.together.pick') : undefined} onAction={mine ? () => router.push(ROUTES.games) : undefined} />
      ) : (
        <>
          <TallyCards tally={tally} />
          <ListGroup title={t('games.together.byGame')}>
            {tally.byGame.map((g) => (
              <ListRow key={g.gameId} leading={<GameThumb gameId={g.gameId} size={48} />} title={gameName(g.gameId)} subtitle={winLine(g)} onPress={() => router.push(ROUTES.gameStatsOf(g.gameId, userId ?? undefined))} />
            ))}
          </ListGroup>
        </>
      )}
      {mine ? (
        <>
          <Button label={t('games.stats.allMatches')} variant="secondary" fullWidth onPress={() => router.push(ROUTES.gameHistory)} />
          <GameStatsVisibility />
        </>
      ) : null}
    </Screen>
  );
}
