import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Button, Card, Text } from '@/shared/components';

import { formatRaceTime, standings, subwayView } from './room';
import type { RoomSnapshot } from '../../engine/types';
import { RIDER_STATUS_LABEL, personName } from '../../labels';

const createStyles = (t: Theme) => ({
  inner: { gap: t.spacing.md },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, minHeight: 44 },
  place: { width: 32 },
  name: { flex: 1, gap: t.spacing.xxs },
});

/** The race in times: places from the server (equal times share a place), each rider's verified time and number of attempts. */
export function SubwayResults({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const session = snapshot.session;
  if (!session) return null;
  const view = subwayView(session.view);
  const byId = new Map(session.players.map((p) => [p.id, p]));
  return (
    <Card>
      <View style={styles.inner}>
        <Text variant="title">{t('games.subway.results.title')}</Text>
        {standings(view.runs).map((r) => {
          const p = byId.get(r.userId);
          return (
            <View key={r.userId} style={styles.row}>
              <Text variant="bodyStrong" style={styles.place}>{r.place !== null ? t('games.results.rank', { rank: r.place }) : '–'}</Text>
              <Avatar name={personName(p)} userId={r.userId} uri={p?.avatarUrl ?? null} size={32} />
              <View style={styles.name}>
                <Text variant={r.userId === me ? 'bodyStrong' : 'body'} numberOfLines={1}>{r.userId === me ? `${personName(p)} (${t('games.results.you')})` : personName(p)}</Text>
                {r.status === 'finished' && r.attempts !== null ? <Text variant="caption" tone="muted">{t('games.subway.results.attempts', { count: r.attempts })}</Text> : null}
              </View>
              <Text variant="bodyStrong">{r.status === 'finished' && r.timeMs !== null ? formatRaceTime(r.timeMs) : RIDER_STATUS_LABEL[r.status]}</Text>
            </View>
          );
        })}
        <Button label={t('games.subway.board.open')} icon="trophy-outline" variant="secondary" onPress={() => router.push(ROUTES.subwayLeaderboard('race'))} />
      </View>
    </Card>
  );
}
