import { Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useCurrentUserId } from '@/features/account/public';
import { useT } from '@/core/i18n';
import { GameLookHeader } from '@/core/navigation';
import { useStyles, type Theme } from '@/core/theme';
import { Chip, EmptyState, IconButton, LoadingState, Notice, Screen, Sheet, Text } from '@/shared/components';

import { BoardList, TimesSwitch } from '../../../components/Boards';

import { LEADERBOARD_PERIODS, formatRaceTime, type SubwayMode, type SubwayPeriod } from '../room';
import { useSubwayLeaderboard } from '../../../hooks/gameQueries';
import { personName } from '../../../labels';
import { formatClock } from '../../../engine/sync';
import { gamesService } from '../../../services';

const createStyles = (t: Theme) => ({
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.xs },
});

/**
 * Subway Game leaderboards: solo and multiplayer, best of the day / week / year / all time. Every time on it was replayed by the
 * server (subway-verify) from the run's buttons; nothing a phone claims is listed.
 */
export function SubwayLeaderboardScreen({ initialMode }: { initialMode?: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const me = useCurrentUserId();
  const [mode, setMode] = useState<SubwayMode>(initialMode === 'race' ? 'race' : 'solo');
  const [period, setPeriod] = useState<SubwayPeriod>('all');
  const [filtering, setFiltering] = useState(false);
  const query = useSubwayLeaderboard(mode, period);
  const PERIOD_LABEL: Record<SubwayPeriod, string> = {
    day: t('games.subway.board.day'),
    week: t('games.subway.board.week'),
    year: t('games.subway.board.year'),
    all: t('games.subway.board.all'),
  };

  if (gamesService.source === 'unavailable') return <Screen><GameLookHeader /><Notice tone="warning" title={t('games.home.unavailableTitle')} message={t('games.home.unavailableMessage')} /></Screen>;
  if (!me) return <Screen><GameLookHeader /><Notice tone="info" message={t('games.subway.board.signIn')} /></Screen>;

  const board = query.data;
  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()} gap={12}>
      <GameLookHeader />
      <Stack.Screen options={{ headerRight: () => <IconButton icon="sliders" label={t('games.subway.board.filters')} onPress={() => setFiltering(true)} /> }} />
      <TimesSwitch game="subway" />
      {query.isPending ? <LoadingState layout="list" /> : null}
      {query.isError ? <Notice tone="error" message={query.error.message} /> : null}
      {board && board.entries.length === 0 ? <EmptyState icon="podium-outline" title={t('games.subway.board.empty')} /> : null}
      <BoardList
        rows={(board?.entries ?? []).map((r) => ({
          userId: r.userId,
          rank: r.rank,
          name: personName(r.user),
          avatarUrl: r.user?.avatarUrl ?? null,
          isMe: r.isMe,
          value: formatClock(r.timeMs / 1000).padStart(5, '0'),
          detail: mode === 'race' ? t('games.subway.results.attempts', { count: r.attempts }) : undefined,
        }))}
      />
      <Sheet scroll visible={filtering} title={t('games.subway.board.filters')} onClose={() => setFiltering(false)}>
        <View style={{ gap: 12, paddingBottom: 8 }}>
          {board ? (
            <Text variant="body" tone="secondary">
              {board.me ? t('games.subway.board.mine', { rank: board.me.rank, time: formatRaceTime(board.me.timeMs) }) : t('games.subway.board.noMine')}
            </Text>
          ) : null}
          <View style={styles.chips}>
            <Chip label={t('games.subway.board.solo')} selected={mode === 'solo'} onPress={() => setMode('solo')} />
            <Chip label={t('games.subway.board.race')} selected={mode === 'race'} onPress={() => setMode('race')} />
          </View>
          <View style={styles.chips}>{LEADERBOARD_PERIODS.map((p) => <Chip key={p} label={PERIOD_LABEL[p]} selected={period === p} onPress={() => setPeriod(p)} />)}</View>
          <Text variant="caption" tone="muted">{mode === 'race' ? t('games.subway.board.rulesRace') : t('games.subway.board.rulesSolo')}</Text>
          <Text variant="caption" tone="muted">{t('games.subway.board.resets')}</Text>
        </View>
      </Sheet>
    </Screen>
  );
}
