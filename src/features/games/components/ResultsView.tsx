import { router } from 'expo-router';
import type { ComponentType } from 'react';
import { ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { SessionRewardFeedback } from '@/features/rewards';
import { DAILY_GAME_CAP } from '@/features/rewards/public';
import { Avatar, Badge, Button, ListGroup, ListRow, NavBar, Text } from '@/shared/components';

import { useGameReward } from '../hooks/gameQueries';
import { formatClock } from '../engine/sync';
import type { RoomSnapshot } from '../engine/types';
import { gameName, personName } from '../labels';
import { gamesService } from '../services';

import { Podium, ResultHeading, RewardSummary, type PodiumEntry } from './ResultSummary';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  top: { paddingHorizontal: t.layout.screenPadding, paddingBottom: 10 },
  body: { paddingHorizontal: t.layout.screenPadding, paddingBottom: 20, gap: 12 },
  bar: { flexDirection: 'row' as const, gap: 10, paddingTop: 10, paddingHorizontal: t.layout.screenPadding, borderTopWidth: 1, borderTopColor: t.colors.border, backgroundColor: t.colors.background },
});

type Run = <T>(call: () => Promise<{ ok: true; value: T } | { ok: false; error: { code: string; message: string } }>) => Promise<T | undefined>;

/** Final results as written once by the server (`game_results`): rank, score, win/draw/loss. */
export function ResultsView({ snapshot, me, run, busy, Extra }: { snapshot: RoomSnapshot; me: string | null; run: Run; busy: boolean; Extra?: ComponentType<{ snapshot: RoomSnapshot; me: string | null }> }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { room, session } = snapshot;
  const byId = new Map((session?.players ?? []).map((p) => [p.id, p]));
  const results = [...snapshot.results].sort((a, b) => a.rank - b.rank);
  const winners = results.filter((r) => r.rank === 1 && r.outcome !== 'loss');
  const draw = winners.length > 1 || results.some((r) => r.outcome === 'draw');
  const mine = results.find((r) => r.userId === me);
  const isHost = me === room.hostId;
  const duration = results[0]?.durationSeconds ?? 0;
  const reward = useGameReward(mine ? session?.id : null).data ?? null;

  const share = () => {
    if (!mine) return;
    void Share.share({ message: t('games.results.shareText', { score: mine.score, rank: mine.rank, game: gameName(room.gameId) }) });
  };
  // Back to the waiting room is the host's call (server: game_rematch); alone in the room, playing again starts straight away.
  const toLobby = () => void run(() => gamesService.rematch(room.id));
  const again = async () => {
    const r = await run(() => gamesService.rematch(room.id));
    if (r !== undefined && room.maxPlayers === 1) await run(() => gamesService.start(room.id));
  };

  const podium: PodiumEntry[] = results.slice(0, 3).map((r) => {
    const p = byId.get(r.userId);
    return { userId: r.userId, name: personName(p), avatarUrl: p?.avatarUrl ?? null, score: r.score, rank: r.rank, isMe: r.userId === me };
  });
  const headline = draw
    ? t('games.results.draw')
    : mine && winners[0]?.userId === me
      ? t('games.results.youWon')
      : winners[0]
        ? t('games.results.won', { name: personName(byId.get(winners[0].userId)) })
        : t('games.results.title');
  const rounds = room.gameId === 'trivia' ? Number(room.settings.rounds ?? 0) : 0;
  const subtitle = `${gameName(room.gameId)} · ${rounds > 0 ? t('games.lobby.questions', { count: rounds }) : formatClock(duration)}`;

  return (
    <View style={styles.root}>
      <View style={[styles.top, { paddingTop: insets.top }]}>
        <NavBar title={t('games.results.screenTitle')} onBack={() => router.replace(ROUTES.games)} />
      </View>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <ResultHeading title={headline} subtitle={subtitle} />
        <Podium entries={podium} />
        {reward ? <RewardSummary gameId={room.gameId} xp={reward.xp} coins={reward.coins} capped={reward.capped} note={t('games.results.reward.capped', { cap: DAILY_GAME_CAP })} /> : null}
        {results.length > 3 ? (
          <ListGroup>
            {results.slice(3).map((r) => {
              const p = byId.get(r.userId);
              return (
                <ListRow
                  key={r.userId}
                  leading={<Avatar name={personName(p)} uri={p?.avatarUrl ?? null} userId={r.userId} size={36} ring={r.userId === me} />}
                  title={`${r.rank}. ${personName(p)}`}
                  subtitle={r.left ? t('games.results.leftGame') : undefined}
                  trailing={<Badge label={String(r.score)} />}
                />
              );
            })}
          </ListGroup>
        ) : null}
        {Extra ? <Extra snapshot={snapshot} me={me} /> : null}
        {reward && session?.id ? <SessionRewardFeedback sessionId={session.id} /> : null}
        {mine ? <Button label={t('games.results.share')} icon="share-outline" variant="ghost" onPress={share} /> : null}
        <Button label={t('games.results.challenge')} icon="people-outline" variant="ghost" onPress={() => router.push(ROUTES.gameNew(room.gameId))} />
        {isHost ? null : <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{t('games.results.waitRematch')}</Text>}
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
        <Button label={t('games.results.toLobby')} variant="secondary" flex onPress={isHost ? toLobby : () => router.replace(ROUTES.games)} />
        <Button label={t('games.results.playAgain')} flex disabled={!isHost} loading={busy} onPress={() => void again()} />
      </View>
    </View>
  );
}
