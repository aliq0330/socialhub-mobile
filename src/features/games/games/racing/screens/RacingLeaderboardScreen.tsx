import { Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { useCurrentUserId } from '@/features/account/public';
import { formatDateTime, formatNumber, useT, useTDynamic } from '@/core/i18n';
import { GameLookHeader } from '@/core/navigation';
import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Chip, EmptyState, IconButton, LoadingState, Notice, Screen, Sheet, Text } from '@/shared/components';

import { BoardList, TimesSwitch } from '../../../components/Boards';

import { RACING_LAPS, RACING_MODES, RACING_PERIODS, RACING_TRACK_IDS, racingBoardKey, type RacingBoardKey, type RacingPeriod } from '../room';
import { useRacingHistory, useRacingLeaderboard } from '../../../hooks/gameQueries';
import { DRIVER_STATUS_LABEL, personName } from '../../../labels';
import { formatClock } from '../../../engine/sync';
import { formatLapTime } from '../engine/best';
import { gamesService } from '../../../services';

const createStyles = (t: Theme) => ({
  group: { gap: t.spacing.xs },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.xs },
  historyRow: { flexDirection: 'row' as const, gap: t.spacing.md, paddingVertical: t.spacing.sm, alignItems: 'flex-start' as const },
  historyBody: { flex: 1, gap: t.spacing.xxs },
});

type Tab = 'board' | 'history';

/**
 * SocialHub Racing leaderboards (phase 3): one board per circuit, number of laps and mode, for today / this week / this year / all
 * time, and my last finished online races. Every result on it was replayed by the server (racing-verify); nothing a phone claims
 * is listed (server: racing_leaderboard, racing_history).
 */
export function RacingLeaderboardScreen({ initial, initialTab }: { initial?: { track?: string; laps?: string; mode?: string }; initialTab?: string }) {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const me = useCurrentUserId();
  const [tab, setTab] = useState<Tab>(initialTab === 'history' ? 'history' : 'board');
  const [key, setKey] = useState<RacingBoardKey>(() => racingBoardKey(initial ?? {}));
  const [period, setPeriod] = useState<RacingPeriod>('all');
  const [filtering, setFiltering] = useState(false);

  if (gamesService.source === 'unavailable') return <Screen><GameLookHeader /><Notice tone="warning" title={t('games.home.unavailableTitle')} message={t('games.home.unavailableMessage')} /></Screen>;
  if (!me) return <Screen><GameLookHeader /><Notice tone="info" message={t('games.racingRoom.board.signIn')} /></Screen>;

  const PERIOD_LABEL: Record<RacingPeriod, string> = {
    day: t('games.racingRoom.board.day'),
    week: t('games.racingRoom.board.week'),
    year: t('games.racingRoom.board.year'),
    all: t('games.racingRoom.board.all'),
  };
  const filters = (
    <>
      <View style={styles.group}>
        <Text variant="captionStrong" tone="secondary">{t('games.racingRoom.board.track')}</Text>
        <View style={styles.chips}>
          {RACING_TRACK_IDS.map((id) => (
            <Chip key={id} label={td(`games.racing.tracks.${id}.name`)} selected={key.track === id} onPress={() => setKey((k) => ({ ...k, track: id }))} />
          ))}
        </View>
      </View>
      <View style={styles.group}>
        <Text variant="captionStrong" tone="secondary">{t('games.racingRoom.board.laps')}</Text>
        <View style={styles.chips}>
          {RACING_LAPS.map((n) => (
            <Chip key={n} label={t('games.racingRoom.board.lapCount', { count: n })} selected={key.laps === n} onPress={() => setKey((k) => ({ ...k, laps: n }))} />
          ))}
        </View>
      </View>
      <View style={styles.group}>
        <Text variant="captionStrong" tone="secondary">{t('games.racingRoom.board.mode')}</Text>
        <View style={styles.chips}>
          {RACING_MODES.map((m) => (
            <Chip key={m} label={td(`games.racing.modes.${m}.name`)} selected={key.mode === m} onPress={() => setKey((k) => ({ ...k, mode: m }))} />
          ))}
        </View>
      </View>
      <View style={styles.group}>
        <Text variant="captionStrong" tone="secondary">{t('games.racingRoom.board.period')}</Text>
        <View style={styles.chips}>{RACING_PERIODS.map((p) => <Chip key={p} label={PERIOD_LABEL[p]} selected={period === p} onPress={() => setPeriod(p)} />)}</View>
      </View>
    </>
  );
  return (
    <Screen gap={12}>
      <GameLookHeader />
      <Stack.Screen options={{ headerRight: () => <IconButton icon="sliders" label={t('games.subway.board.filters')} onPress={() => setFiltering(true)} /> }} />
      <TimesSwitch game="racing" />
      {tab === 'board' ? <Board boardKey={key} period={period} /> : <History />}
      <Sheet visible={filtering} title={t('games.subway.board.filters')} onClose={() => setFiltering(false)}>
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 12, paddingBottom: 8 }}>
          <View style={styles.chips}>
            <Chip label={t('games.racingRoom.board.tabBoard')} selected={tab === 'board'} onPress={() => setTab('board')} />
            <Chip label={t('games.racingRoom.board.tabHistory')} selected={tab === 'history'} onPress={() => setTab('history')} />
          </View>
          {tab === 'board' ? <MyRacingLine boardKey={key} period={period} periodLabel={PERIOD_LABEL[period]} /> : null}
          {tab === 'board' ? filters : null}
          <Text variant="caption" tone="muted">{t('games.racingRoom.board.rules')}</Text>
          <Text variant="caption" tone="muted">{t('games.racingRoom.board.resets')}</Text>
        </ScrollView>
      </Sheet>
    </Screen>
  );
}

/** Which board is shown and where I stand on it. */
function MyRacingLine({ boardKey, period, periodLabel }: { boardKey: RacingBoardKey; period: RacingPeriod; periodLabel: string }) {
  const t = useT();
  const td = useTDynamic();
  const board = useRacingLeaderboard(boardKey, period).data;
  const drift = boardKey.mode === 'drift';
  return (
    <>
      <Text variant="caption" tone="secondary">
        {t('games.racingRoom.board.heading', {
          track: td(`games.racing.tracks.${boardKey.track}.name`),
          laps: t('games.racingRoom.board.lapCount', { count: boardKey.laps }),
          mode: td(`games.racing.modes.${boardKey.mode}.name`),
        })}
        {` · ${periodLabel}`}
      </Text>
      {board ? (
        <Text variant="body" tone="secondary">
          {board.me
            ? drift
              ? t('games.racingRoom.board.mineDrift', { rank: board.me.rank, score: formatNumber(board.me.driftScore), time: formatLapTime(board.me.timeMs) })
              : t('games.racingRoom.board.mine', { rank: board.me.rank, time: formatLapTime(board.me.timeMs) })
            : t('games.racingRoom.board.noMine')}
        </Text>
      ) : null}
    </>
  );
}

function Board({ boardKey, period }: { boardKey: RacingBoardKey; period: RacingPeriod }) {
  const t = useT();
  const query = useRacingLeaderboard(boardKey, period);
  const board = query.data;
  const drift = boardKey.mode === 'drift';
  return (
    <>
      {query.isPending ? <LoadingState layout="list" /> : null}
      {query.isError ? <Notice tone="error" message={query.error.message} /> : null}
      {board && board.entries.length === 0 ? <EmptyState icon="podium-outline" title={t('games.racingRoom.board.empty')} /> : null}
      <BoardList
        rows={(board?.entries ?? []).map((r) => ({
          userId: r.userId,
          rank: r.rank,
          name: personName(r.user),
          avatarUrl: r.user?.avatarUrl ?? null,
          isMe: r.isMe,
          value: drift ? formatNumber(r.driftScore) : formatClock(r.timeMs / 1000).padStart(5, '0'),
        }))}
      />
    </>
  );
}

function History() {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const query = useRacingHistory();
  const items = query.data ?? [];
  return (
    <>
      {query.isPending ? <LoadingState layout="list" /> : null}
      {query.isError ? <Notice tone="error" message={query.error.message} /> : null}
      {query.isSuccess && items.length === 0 ? <EmptyState icon="podium-outline" title={t('games.racingRoom.board.historyEmpty')} /> : null}
      <View>
        {items.map((h) => {
          const drift = h.mode === 'drift';
          const result =
            h.status === 'finished' && h.place !== null && h.timeMs !== null
              ? drift
                ? t('games.racingRoom.board.historyPlaceDrift', { place: h.place, drivers: h.drivers, score: formatNumber(h.driftScore ?? 0) })
                : t('games.racingRoom.board.historyPlace', { place: h.place, drivers: h.drivers, time: formatLapTime(h.timeMs) })
              : t('games.racingRoom.board.historyOut', { status: DRIVER_STATUS_LABEL[h.status], drivers: h.drivers });
          const winner = h.winner
            ? t('games.racingRoom.board.winner', { name: h.winner.user ? personName(h.winner.user) : t('games.racingRoom.board.someone') })
            : t('games.racingRoom.board.noWinner');
          return (
            <View key={h.sessionId} style={styles.historyRow}>
              <Avatar name={td(`games.racing.tracks.${h.track}.name`)} uri={null} size={40} />
              <View style={styles.historyBody}>
                <Text variant="bodyStrong" numberOfLines={2}>
                  {t('games.racingRoom.board.heading', {
                    track: td(`games.racing.tracks.${h.track}.name`),
                    laps: t('games.racingRoom.board.lapCount', { count: h.laps }),
                    mode: td(`games.racing.modes.${h.mode}.name`),
                  })}
                </Text>
                <Text variant="caption" tone="secondary">{result}</Text>
                <Text variant="caption" tone="secondary">{winner}</Text>
                {h.at ? <Text variant="caption" tone="muted">{formatDateTime(h.at)}</Text> : null}
              </View>
            </View>
          );
        })}
      </View>
    </>
  );
}
