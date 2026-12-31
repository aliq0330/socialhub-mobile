import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDate, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Badge, Button, Chip, EmptyState, ListGroup, ListRow, LoadingState, Notice, Screen, Text } from '@/shared/components';

import { GameThumb } from '../components/Covers';
import type { HistoryEntry } from '../engine/types';
import { useGameHistory, useKeepHistoryEntry } from '../hooks/gameQueries';
import { gameName } from '../labels';
import { gamesService } from '../services';

const createStyles = (t: Theme) => ({
  bleed: { marginHorizontal: -t.layout.screenPadding, flexGrow: 0 },
  chips: { paddingHorizontal: t.layout.screenPadding, gap: 8 },
});

const DAY = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** My finished games, newest first, from the immutable results. A row opens that game's result. */
export function GameHistoryScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const first = useGameHistory();
  const keep = useKeepHistoryEntry();
  const [wonOnly, setWonOnly] = useState(false);
  const [more, setMore] = useState<HistoryEntry[]>([]);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMore([]);
    setDone(false);
  }, [first.data]);

  const all = [...(first.data ?? []), ...more];
  const rows = wonOnly ? all.filter((h) => h.outcome === 'win') : all;
  const today = startOfDay(new Date());
  const age = (h: HistoryEntry) => Math.round((today - startOfDay(new Date(h.playedAt))) / DAY);
  const when = (h: HistoryEntry) => {
    const days = age(h);
    if (days <= 0) return t('games.history.today');
    if (days === 1) return t('games.history.yesterday');
    return days < 7 ? formatDate(h.playedAt, 'weekdayLong') : formatDate(h.playedAt, 'dayMonth');
  };
  const groups = [
    { key: 'week', title: t('games.history.thisWeek'), rows: rows.filter((h) => age(h) < 7) },
    { key: 'older', title: t('games.history.older'), rows: rows.filter((h) => age(h) >= 7) },
  ].filter((g) => g.rows.length > 0);

  const open = (h: HistoryEntry) => {
    keep(h);
    router.push(ROUTES.gameResult(h.sessionId));
  };
  const loadMore = async () => {
    const last = all[all.length - 1];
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
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
        <Chip label={t('games.history.filterAll')} selected={!wonOnly} onPress={() => setWonOnly(false)} />
        <Chip label={t('games.history.filterWon')} selected={wonOnly} onPress={() => setWonOnly(true)} />
      </ScrollView>
      {first.isPending ? <LoadingState layout="list" /> : null}
      {first.isError ? <Notice tone="error" message={first.error.message} /> : null}
      {error ? <Notice tone="error" message={error} /> : null}
      {first.isSuccess && rows.length === 0 ? <EmptyState icon="gamepad" title={t('games.history.empty')} /> : null}
      {groups.map((g) => (
        <ListGroup key={g.key} title={g.title}>
          {g.rows.map((h) => {
            return (
              <ListRow
                key={h.sessionId}
                leading={<GameThumb gameId={h.gameId} size={48} />}
                title={gameName(h.gameId)}
                subtitle={[when(h), t('games.history.players', { count: h.players }), h.quick === null ? null : t(h.quick ? 'games.stats.quick' : 'games.stats.room')].filter(Boolean).join(' · ')}
                trailing={<Badge label={`${h.rank}.`} tone={h.rank === 1 ? 'live' : 'neutral'} />}
                onPress={h.open ? () => open(h) : undefined}
              />
            );
          })}
        </ListGroup>
      ))}
      <Text variant="caption" tone="secondary">{t('games.history.noComputer')}</Text>
      {all.length >= 30 && !done ? <Button label={t('games.history.loadMore')} variant="secondary" loading={loading} onPress={() => void loadMore()} /> : null}
    </Screen>
  );
}
