import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';

import { formatNumber, useT, useTDynamic } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { SessionRewardFeedback, useRefreshRewards } from '@/features/rewards';
import { DAILY_REWARD_CAP } from '@/features/rewards/public';
import { Avatar, Badge, Button, Card, Notice, Text } from '@/shared/components';

import { racingStandings, racingView, type RacingReward } from './room';
import type { RoomSnapshot } from '../../engine/types';
import { DRIVER_STATUS_LABEL, personName } from '../../labels';
import { formatLapTime } from './engine/best';

const createStyles = (t: Theme) => ({
  inner: { gap: t.spacing.md },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, minHeight: 44 },
  place: { width: 32 },
  name: { flex: 1, gap: t.spacing.xxs },
  right: { alignItems: 'flex-end' as const, gap: t.spacing.xxs },
  reward: { gap: t.spacing.sm, paddingTop: t.spacing.sm, borderTopWidth: 1, borderTopColor: t.colors.border },
  badges: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
});

/** What the server booked for me (phase 6): XP, coins, first race of the day, daily limit, level up, streak. */
function RewardBox({ reward }: { reward: RacingReward }) {
  const t = useT();
  const styles = useStyles(createStyles);
  return (
    <View style={styles.reward}>
      <Text variant="subheading">{t('games.racingRoom.results.reward.title')}</Text>
      {reward.capped ? (
        <Notice tone="info" message={t('games.racingRoom.results.reward.capped', { cap: DAILY_REWARD_CAP })} />
      ) : (
        <Text variant="bodyStrong">{t('games.racingRoom.results.reward.amounts', { xp: formatNumber(reward.xp), coins: formatNumber(reward.coins) })}</Text>
      )}
      {reward.firstToday ? <Text variant="caption" tone="secondary">{t('games.racingRoom.results.reward.firstToday')}</Text> : null}
      <View style={styles.badges}>
        {reward.levelAfter > reward.levelBefore ? <Badge label={t('games.racingRoom.results.reward.levelUp', { level: reward.levelAfter })} tone="primary" icon="trending-up-outline" /> : null}
        {reward.streak > 1 ? <Badge label={t('games.racingRoom.results.reward.streak', { count: reward.streak })} tone="warning" icon="flame" /> : null}
      </View>
      <Text variant="caption" tone="muted">{t('games.racingRoom.results.reward.where')}</Text>
    </View>
  );
}

/**
 * The race in results: places from the server (by verified time, or drift points in drift mode; equal results share a place),
 * each driver's verified time, best lap, drift points and car.
 */
export function RacingResults({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const session = snapshot.session;
  const refreshRewards = useRefreshRewards();
  const view = racingView(session?.view);
  const rewarded = view.reward !== null;
  // The profile's level and coins change with this race: read them again once the server booked the reward.
  useEffect(() => {
    if (rewarded) refreshRewards();
  }, [rewarded, session?.id, refreshRewards]);
  if (!session) return null;
  const byId = new Map(session.players.map((p) => [p.id, p]));
  const drift = view.settings.mode === 'drift';
  return (
    <Card>
      <View style={styles.inner}>
        <Text variant="title">{t('games.racingRoom.results.title')}</Text>
        <Text variant="caption" tone="secondary">{td(`games.racing.tracks.${view.settings.track}.name`)} · {td(`games.racing.modes.${view.settings.mode}.name`)}</Text>
        {racingStandings(view.runs, view.settings.mode).map((r) => {
          const p = byId.get(r.userId);
          const done = r.status === 'finished' && r.timeMs !== null;
          return (
            <View key={r.userId} style={styles.row}>
              <Text variant="bodyStrong" style={styles.place}>{r.place !== null ? t('games.results.rank', { rank: r.place }) : '–'}</Text>
              <Avatar name={personName(p)} userId={r.userId} uri={p?.avatarUrl ?? null} size={32} />
              <View style={styles.name}>
                <Text variant={r.userId === me ? 'bodyStrong' : 'body'} numberOfLines={1}>{r.userId === me ? `${personName(p)} (${t('games.results.you')})` : personName(p)}</Text>
                {r.vehicleId ? <Text variant="caption" tone="muted" numberOfLines={1}>{td(`games.racing.cars.${r.vehicleId}.name`)}</Text> : null}
              </View>
              <View style={styles.right}>
                <Text variant="bodyStrong">{done ? (drift ? formatNumber(r.driftScore ?? 0) : formatLapTime(r.timeMs)) : DRIVER_STATUS_LABEL[r.status]}</Text>
                {done && drift ? <Text variant="caption" tone="muted">{formatLapTime(r.timeMs)}</Text> : null}
                {done && !drift && r.bestLapMs !== null ? <Text variant="caption" tone="muted">{t('games.racingRoom.results.bestLap', { time: formatLapTime(r.bestLapMs) })}</Text> : null}
              </View>
            </View>
          );
        })}
        {view.reward ? <RewardBox reward={view.reward} /> : null}
        {view.reward ? <SessionRewardFeedback sessionId={session.id} /> : null}
        <Button
          label={t('games.racingRoom.results.board')}
          icon="trophy-outline"
          variant="secondary"
          onPress={() => router.push(ROUTES.racingLeaderboard({ track: view.settings.track, laps: view.settings.laps, mode: view.settings.mode }))}
        />
      </View>
    </Card>
  );
}
