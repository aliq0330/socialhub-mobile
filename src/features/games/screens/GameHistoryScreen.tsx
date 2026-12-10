import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { formatDateTime, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Card, LoadingState, Notice, Screen, Text } from '@/shared/components';

import type { HistoryEntry } from '../engine/types';
import { useGameHistory } from '../hooks/gameQueries';
import { OUTCOME_LABEL, gameName, personName } from '../labels';
import { gamesService } from '../services';

const createStyles = (t: Theme) => ({ gap: { gap: t.spacing.md }, inner: { gap: t.spacing.xs } });

/** My finished games, newest first, from the immutable results. */
export function GameHistoryScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const first = useGameHistory();
  const [more, setMore] = useState<HistoryEntry[]>([]);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMore([]);
    setDone(false);
  }, [first.data]);

  const rows = [...(first.data ?? []), ...more];
  const loadMore = async () => {
    const last = rows[rows.length - 1];
    if (!last) return;
    setLoading(true);
    const r = await gamesService.history(last.playedAt);
    setLoading(false);
    if (!r.ok) return setError(r.error.message);
    if (r.value.length === 0) setDone(true);
    setMore((m) => [...m, ...r.value]);
  };

  return (
    <Screen refreshing={first.isRefetching} onRefresh={() => void first.refetch()}>
      <View style={styles.gap}>
        {first.isPending ? <LoadingState layout="list" /> : null}
        {first.isError ? <Notice tone="error" message={first.error.message} /> : null}
        {error ? <Notice tone="error" message={error} /> : null}
        {first.isSuccess && rows.length === 0 ? <Text variant="body" tone="secondary">{t('games.history.empty')}</Text> : null}
        {rows.map((h) => (
          <Card key={h.sessionId}>
            <View style={styles.inner}>
              <Text variant="bodyStrong">{`${gameName(h.gameId)} · ${h.roomName}`}</Text>
              <Text variant="body">{t('games.history.row', { outcome: OUTCOME_LABEL[h.outcome], rank: h.rank, score: h.score })}</Text>
              <Text variant="caption" tone="secondary">
                {h.opponents.length > 0 ? t('games.history.vs', { names: h.opponents.map((o) => personName(o.user)).join(', ') }) : t('games.history.solo')}
              </Text>
              <Text variant="caption" tone="muted">{formatDateTime(h.playedAt)}</Text>
            </View>
          </Card>
        ))}
        {rows.length >= 30 && !done ? <Button label={t('games.history.loadMore')} variant="secondary" loading={loading} onPress={() => void loadMore()} /> : null}
      </View>
    </Screen>
  );
}
