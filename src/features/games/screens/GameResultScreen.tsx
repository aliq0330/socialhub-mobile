import { router } from 'expo-router';
import { View } from 'react-native';

import { useMyProfile } from '@/features/account/public';
import { ROUTES } from '@/core/config';
import { formatDateTime, useT } from '@/core/i18n';
import { DAILY_GAME_CAP } from '@/features/rewards/public';
import { Avatar, Badge, Button, EmptyState, ListGroup, ListRow, LoadingState, Notice, Screen } from '@/shared/components';

import { ResultStage, RewardSummary, type PodiumEntry } from '../components/ResultSummary';
import { GAME_MANIFESTS } from '../engine/catalog';
import { shownScore } from '../engine/shownScore';
import { useGameReward, useHistoryEntry } from '../hooks/gameQueries';
import { useIsGameOpen } from '../hooks/offered';
import { gameName, personName } from '../labels';

/** The result of one finished game, opened from my history. */
export function GameResultScreen({ sessionId }: { sessionId: string }) {
  const t = useT();
  const { entry, isPending, error } = useHistoryEntry(sessionId);
  const me = useMyProfile().data;
  const reward = useGameReward(entry ? sessionId : null).data ?? null;

  const again = useIsGameOpen(entry?.gameId ?? '');

  if (isPending) return <Screen><LoadingState layout="list" /></Screen>;
  if (!entry) return <Screen>{error ? <Notice tone="error" message={error.message} /> : <EmptyState icon="gamepad" title={t('games.history.notFound')} />}</Screen>;

  const mine: PodiumEntry = { userId: me?.id ?? '', name: me?.displayName || t('games.results.you'), avatarUrl: me?.avatarUrl ?? null, score: shownScore(entry.gameId, entry.score), rank: entry.rank, isMe: true };
  const everyone: PodiumEntry[] = [
    mine,
    ...entry.opponents.map((o, i) => ({ userId: o.user?.id ?? `opponent-${i}`, name: personName(o.user), avatarUrl: o.user?.avatarUrl ?? null, score: shownScore(entry.gameId, o.score), rank: o.rank, isMe: false })),
  ].sort((a, b) => a.rank - b.rank);
  const headline = entry.outcome === 'win'
    ? t('games.results.youWon')
    : entry.outcome === 'draw'
      ? t('games.results.draw')
      : t('games.results.won', { name: everyone[0]!.name });
  const multi = (GAME_MANIFESTS.find((m) => m.id === entry.gameId)?.maxPlayers ?? 1) > 1;

  return (
    <Screen
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label={t('games.results.toLobby')} variant="secondary" flex onPress={() => router.dismissTo(ROUTES.games)} />
          {again ? <Button label={t('games.results.playAgain')} flex onPress={() => router.push(multi ? ROUTES.gameMatch(entry.gameId) : ROUTES.gameNew(entry.gameId))} /> : null}
        </View>
      }
    >
      <ResultStage title={headline} subtitle={`${gameName(entry.gameId)} · ${formatDateTime(entry.playedAt)}`} entries={everyone.slice(0, 3)} />
      {reward ? <RewardSummary gameId={entry.gameId} xp={reward.xp} coins={reward.coins} capped={reward.capped} note={t('games.results.reward.capped', { cap: DAILY_GAME_CAP })} /> : null}
      {everyone.length > 3 ? (
        <ListGroup>
          {everyone.slice(3).map((e) => (
            <ListRow key={e.userId} leading={<Avatar name={e.name} uri={e.avatarUrl} userId={e.userId} size={36} ring={e.isMe} />} title={`${e.rank}. ${e.name}`} trailing={e.score === null ? undefined : <Badge label={String(e.score)} />} />
          ))}
        </ListGroup>
      ) : null}
    </Screen>
  );
}
