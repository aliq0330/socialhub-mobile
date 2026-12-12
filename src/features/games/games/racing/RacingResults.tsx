import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';

import { formatNumber, useT, useTDynamic } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Button, Card, Text } from '@/shared/components';

import { racingStandings, racingView } from '../../engine/racing';
import type { RoomSnapshot } from '../../engine/types';
import { DRIVER_STATUS_LABEL, personName } from '../../labels';
import { formatLapTime } from '../../racing/engine/best';

const createStyles = (t: Theme) => ({
  inner: { gap: t.spacing.md },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, minHeight: 44 },
  place: { width: 32 },
  name: { flex: 1, gap: t.spacing.xxs },
  right: { alignItems: 'flex-end' as const, gap: t.spacing.xxs },
});

/**
 * The race in results: places from the server (by verified time, or drift points in drift mode; equal results share a place),
 * each driver's verified time, best lap, drift points and car.
 */
export function RacingResults({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const session = snapshot.session;
  if (!session) return null;
  const view = racingView(session.view);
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
              <Avatar name={personName(p)} uri={p?.avatarUrl ?? null} size={32} />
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
