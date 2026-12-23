import { Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useCurrentUserId } from '@/features/account/public';
import { useT } from '@/core/i18n';
import { GameLookHeader } from '@/core/navigation';
import { useStyles, type Theme } from '@/core/theme';
import { Chip, EmptyState, IconButton, LoadingState, Notice, Screen, Segmented, Sheet, Text } from '@/shared/components';

import { BoardList, TimesSwitch } from '../../../components/Boards';

import { COURSE_IDS, LEVEL_IDS, type CourseId, type LevelId } from '../engine/rules';
import { COURSE_LABEL, LEVEL_LABEL } from '../labels';
import { useRideChoice } from '../store';
import { LEADERBOARD_PERIODS, formatRaceTime, type SubwayMode, type SubwayPeriod } from '../room';
import { useSubwayLeaderboard } from '../../../hooks/gameQueries';
import { personName } from '../../../labels';
import { formatClock } from '../../../engine/sync';
import { gamesService } from '../../../services';

const createStyles = (t: Theme) => ({
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.xs },
});

/**
 * The leaderboards of Rüzgâr Kuryeleri: one per course and level, solo and in races, best of the day / week / year / all time. Every time on it was replayed by the
 * server (subway-verify) from the run's buttons; nothing a phone claims is listed.
 */
export function SubwayLeaderboardScreen({ initialMode }: { initialMode?: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const me = useCurrentUserId();
  const [mode, setMode] = useState<SubwayMode>(initialMode === 'race' ? 'race' : 'solo');
  const [period, setPeriod] = useState<SubwayPeriod>('all');
  const [filtering, setFiltering] = useState(false);
  // The course and level played last, until another is picked here.
  const { choice } = useRideChoice();
  const [picked, pick] = useState<{ course?: CourseId; level?: LevelId }>({});
  const course = picked.course ?? choice.course;
  const level = picked.level ?? choice.level;
  const query = useSubwayLeaderboard({ mode, period, course, level });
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
      <View style={styles.chips}>{COURSE_IDS.map((c) => <Chip key={c} label={COURSE_LABEL[c]} selected={c === course} onPress={() => pick((x) => ({ ...x, course: c }))} />)}</View>
      <Segmented<LevelId> options={LEVEL_IDS.map((value) => ({ value, label: LEVEL_LABEL[value] }))} value={level} onChange={(next) => pick((x) => ({ ...x, level: next }))} accessibilityLabel={t('games.solo.subway.home.level')} />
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
