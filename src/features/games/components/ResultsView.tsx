import { useState, type ComponentType } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { SessionRewardFeedback } from '@/features/rewards';
import { DAILY_GAME_CAP } from '@/features/rewards/public';
import { Avatar, Badge, Button, IconButton, ListGroup, ListRow, NavBar, Notice, Text } from '@/shared/components';

import { ChipResult } from '../chips/ChipResult';
import { chatBelow } from '@/features/chat/public';
import { leaveGame, leaveLabel, venueOf } from '../exit';
import { useGameReward } from '../hooks/gameQueries';
import { formatClock } from '../engine/sync';
import type { RoomSnapshot } from '../engine/types';
import { headline } from '../engine/headline';
import { shownScore } from '../engine/shownScore';
import { isQuickHall } from '../engine/lifecycle';
import { gameName, headlineText, personName } from '../labels';
import { gamesService } from '../services';

import { BondGains } from './BondCard';
import { ResultShareSheet } from './ResultShareSheet';
import { ResultStage, RewardSummary, type PodiumEntry } from './ResultSummary';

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
  const mine = results.find((r) => r.userId === me);
  // after a quick match anybody may ask for another one
  const isHost = me === room.hostId || isQuickHall(snapshot);
  /** Opened from a venue or a chat: that is where one goes back to. */
  const away = venueOf(room.venueRoomId) !== null || chatBelow() !== null;
  const back = () => leaveGame(room.venueRoomId);
  const duration = results[0]?.durationSeconds ?? 0;
  const booked = useGameReward(mine ? session?.id : null).data;
  const reward = booked ?? null;
  // people against the computer: nothing is earned and nothing counts, and the page says why
  const noRival = booked === null && mine && !mine.left && room.maxPlayers > 1 && (results.length === 1 || room.settings.sides === 'together');

  const [sharing, setSharing] = useState(false);
  // Back to the waiting room is the host's call (server: game_rematch); alone in the room, playing again starts straight away.
  const toLobby = () => void run(() => gamesService.rematch(room.id));
  const again = async () => {
    const r = await run(() => gamesService.rematch(room.id));
    if (r !== undefined && room.maxPlayers === 1) await run(() => gamesService.start(room.id));
  };

  const podium: PodiumEntry[] = results.slice(0, 3).map((r) => {
    const p = byId.get(r.userId);
    return { userId: r.userId, name: personName(p), avatarUrl: p?.avatarUrl ?? null, score: shownScore(room.gameId, r.score, room.settings), rank: r.rank, isMe: r.userId === me };
  });
  const title = headlineText(headline(results, me), (id) => personName(byId.get(id)));
  const rounds = room.gameId === 'trivia' ? Number(room.settings.rounds ?? 0) : 0;
  const subtitle = `${gameName(room.gameId)} · ${rounds > 0 ? t('games.lobby.questions', { count: rounds }) : formatClock(duration)}`;

  return (
    <View style={styles.root}>
      <View style={[styles.top, { paddingTop: insets.top }]}>
        <NavBar title={t('games.results.screenTitle')} onBack={back} right={mine ? <IconButton icon="share" label={t('games.results.share')} onPress={() => setSharing(true)} /> : undefined} />
      </View>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <ResultStage title={title} subtitle={subtitle} entries={podium} />
        <BondGains risen sessionId={mine ? session?.id : null} />
        <ChipResult gameId={room.gameId} matchId={session?.id ?? null} stake={room.stake} me={me} nameOf={(id) => personName(byId.get(id))} />
        {noRival ? <Notice tone="info" message={t('games.results.reward.computer')} /> : null}
        {reward ? <RewardSummary gameId={room.gameId} xp={reward.xp} coins={reward.coins} capped={reward.capped} note={t('games.results.reward.capped', { cap: DAILY_GAME_CAP })} hint={reward.sameFull ? t('games.results.reward.sameFull') : reward.roomFull ? t('games.results.reward.roomFull') : reward.short ? t('games.results.reward.short') : reward.halved ? t('games.results.reward.halved') : undefined} /> : null}
        <BondGains sessionId={mine ? session?.id : null} />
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
                  trailing={<Badge label={String(shownScore(room.gameId, r.score, room.settings))} />}
                />
              );
            })}
          </ListGroup>
        ) : null}
        {Extra ? <Extra snapshot={snapshot} me={me} /> : null}
        {reward && session?.id ? <SessionRewardFeedback sessionId={session.id} /> : null}
        {isHost ? null : <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{t('games.results.waitRematch')}</Text>}
      </ScrollView>

      {mine ? <ResultShareSheet visible={sharing} onClose={() => setSharing(false)} gameId={room.gameId} rank={mine.rank} players={results.length} score={shownScore(room.gameId, mine.score, room.settings) ?? mine.score} /> : null}

      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
        {away
          ? <Button label={t(leaveLabel(room.venueRoomId))} variant="secondary" flex onPress={back} />
          : <Button label={t(isQuickHall(snapshot) ? 'games.lobby.leaveShort' : 'games.results.toLobby')} variant="secondary" flex onPress={isHost && !isQuickHall(snapshot) ? toLobby : back} />}
        <Button label={t('games.results.playAgain')} flex disabled={!isHost} loading={busy} onPress={() => void again()} />
      </View>
    </View>
  );
}
