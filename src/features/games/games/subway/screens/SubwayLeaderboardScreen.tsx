import { useState } from 'react';
import { View } from 'react-native';

import { useCurrentUserId } from '@/features/account/public';
import { useT } from '@/core/i18n';
import { GameLookHeader } from '@/core/navigation';
import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Card, Chip, ListItem, LoadingState, Notice, Screen, Text } from '@/shared/components';

import { LEADERBOARD_PERIODS, formatRaceTime, type SubwayMode, type SubwayPeriod } from '../room';
import { useSubwayLeaderboard } from '../../../hooks/gameQueries';
import { personName } from '../../../labels';
import { gamesService } from '../../../services';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.lg },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.xs },
  inner: { gap: t.spacing.xs },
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
  const [period, setPeriod] = useState<SubwayPeriod>('day');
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
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <GameLookHeader />
      <View style={styles.gap}>
        <View style={styles.chips}>
          <Chip label={t('games.subway.board.solo')} icon="person-outline" selected={mode === 'solo'} onPress={() => setMode('solo')} />
          <Chip label={t('games.subway.board.race')} icon="people-outline" selected={mode === 'race'} onPress={() => setMode('race')} />
        </View>
        <View style={styles.chips}>{LEADERBOARD_PERIODS.map((p) => <Chip key={p} label={PERIOD_LABEL[p]} selected={period === p} onPress={() => setPeriod(p)} />)}</View>
        {board ? (
          <Card>
            <View style={styles.inner}>
              <Text variant="subheading">{PERIOD_LABEL[period]}</Text>
              <Text variant="body" tone="secondary">
                {board.me ? t('games.subway.board.mine', { rank: board.me.rank, time: formatRaceTime(board.me.timeMs) }) : t('games.subway.board.noMine')}
              </Text>
            </View>
          </Card>
        ) : null}
        {query.isPending ? <LoadingState layout="list" /> : null}
        {query.isError ? <Notice tone="error" message={query.error.message} /> : null}
        {board && board.entries.length === 0 ? <Text variant="body" tone="secondary">{t('games.subway.board.empty')}</Text> : null}
        <View>
          {(board?.entries ?? []).map((r) => (
            <ListItem
              key={r.userId}
              title={`${t('games.results.rank', { rank: r.rank })} ${personName(r.user)}${r.isMe ? ` (${t('games.results.you')})` : ''}`}
              subtitle={mode === 'race' ? `${formatRaceTime(r.timeMs)} · ${t('games.subway.results.attempts', { count: r.attempts })}` : formatRaceTime(r.timeMs)}
              leading={<Avatar name={personName(r.user)} uri={r.user?.avatarUrl ?? null} size={40} />}
            />
          ))}
        </View>
        <Text variant="caption" tone="muted">{mode === 'race' ? t('games.subway.board.rulesRace') : t('games.subway.board.rulesSolo')}</Text>
        <Text variant="caption" tone="muted">{t('games.subway.board.resets')}</Text>
      </View>
    </Screen>
  );
}
