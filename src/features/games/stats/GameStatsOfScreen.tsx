import { Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { formatNumber, formatPercent, useT, useTDynamic } from '@/core/i18n';
import { Badge, EmptyState, ErrorState, LoadMore, LoadingState, Notice, Screen, SectionHeader, StatCell, Text } from '@/shared/components';

import { gameName, personName } from '../labels';
import { firstKind, shownNumbers, type MatchKind, type Shown } from './engine';
import { useGameStatsOf, useMatches } from './hooks';
import { KindTabs, MatchRows, TallyCards } from './parts';

const valueOf = (s: Shown) => (s.as === 'share' ? formatPercent(s.value) : s.as === 'ratio' ? formatNumber(s.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : formatNumber(s.value));

/** One game of a person: the sums, the numbers of that very game, what was earned in it, and every match. */
export function GameStatsOfScreen({ gameId, userId = null }: { gameId: string; userId?: string | null }) {
  const t = useT();
  const td = useTDynamic();
  const q = useGameStatsOf(gameId, userId);
  const [chosen, setKind] = useState<MatchKind | null>(null);
  const s = q.data;
  const kind = chosen ?? (s ? firstKind(s) : 'quick');
  const matches = useMatches(gameId, userId, kind, !!s && !s.hidden);
  const head = <Stack.Screen options={{ title: gameName(gameId) }} />;

  if (q.isPending) return <Screen>{head}<LoadingState layout="list" count={5} /></Screen>;
  if (q.isError) return <Screen>{head}<ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></Screen>;
  if (!s) return <Screen scroll={false}>{head}<EmptyState icon="chart" title={t('games.stats.soon')} /></Screen>;
  if (s.hidden) return <Screen scroll={false}>{head}<EmptyState icon="lock-closed-outline" title={t('games.stats.hidden')} /></Screen>;
  const tally = s[kind];
  const numbers = shownNumbers(gameId, tally);

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void Promise.all([q.refetch(), matches.refetch()])}>
      {head}
      {userId ? <Text variant="caption" tone="secondary">{personName(s.user)}</Text> : null}
      <KindTabs value={kind} onChange={setKind} />
      {tally.games === 0 ? <EmptyState icon="gamepad" title={t('games.stats.none')} /> : <TallyCards tally={tally} />}
      {numbers.length > 0 ? (
        <View style={{ gap: 8 }}>
          <SectionHeader title={t('games.stats.numbers')} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {numbers.map((n) => (
              <View key={n.line} style={{ flexBasis: '30%', flexGrow: 1, flexDirection: 'row' }}>
                <StatCell value={valueOf(n)} label={t(`games.stats.lines.${n.line}`)} />
              </View>
            ))}
          </View>
          <Text variant="caption" tone="secondary">{t('games.stats.onlyPeople')}</Text>
        </View>
      ) : null}
      {s.achievementsTotal > 0 ? (
        <View style={{ gap: 8 }}>
          <SectionHeader title={t('games.stats.achievements', { have: formatNumber(s.achievements.length), all: formatNumber(s.achievementsTotal) })} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {s.achievements.map((a) => <Badge key={a.id} label={td(`rewards.achievements.${a.id}.title`, a.id.replace(/_/g, ' '))} tone="primary" icon="trophy-outline" />)}
          </View>
        </View>
      ) : null}
      {matches.isPending ? <LoadingState layout="list" count={3} /> : null}
      {matches.isError ? <Notice tone="error" message={matches.error.message} /> : null}
      {matches.data?.length ? <MatchRows title={t('games.together.matches')} matches={matches.data} named={false} /> : null}
      <LoadMore query={matches} />
    </Screen>
  );
}
