import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDate, formatNumber, useT } from '@/core/i18n';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, IconButton, ListGroup, ListRow, LoadingState, LoadMore, Notice, Screen, Text } from '@/shared/components';

import { BondRulesSheet, BondView } from '../components/BondCard';
import { GameThumb } from '../components/Covers';
import type { TogetherGame, TogetherMatch } from '../engine/bond';
import { shownScore } from '../engine/shownScore';
import { useKeepHistoryEntry, useTogether, useTogetherMatches } from '../hooks/gameQueries';
import { gameName, personName } from '../labels';

const SHOWN = 5;

/** What I and one other person played together: who is ahead, game by game, our bond, and every match with its result. */
export function TogetherScreen({ userId }: { userId: string }) {
  const t = useT();
  const summary = useTogether(userId);
  const matches = useTogetherMatches(userId);
  const keep = useKeepHistoryEntry();
  const [rules, setRules] = useState(false);
  const [allGames, setAllGames] = useState(false);

  if (summary.isPending) return <Screen><LoadingState layout="list" count={5} /></Screen>;
  if (summary.isError) return <Screen><ErrorState message={summary.error.message} onRetry={() => void summary.refetch()} /></Screen>;
  const s = summary.data;
  const name = personName(s.user);
  const refresh = () => void Promise.all([summary.refetch(), matches.refetch()]);

  const tally = (g: TogetherGame) => {
    const draws = g.count - g.aheadMe - g.aheadOther - g.together;
    return [t('games.together.tally', { me: formatNumber(g.aheadMe), other: formatNumber(g.aheadOther), name }), g.together > 0 ? t('games.together.wonTogether', { count: g.together }) : null, draws > 0 ? t('games.together.draws', { count: draws }) : null].filter(Boolean).join(' · ');
  };
  const scores = (m: TogetherMatch): string | null => {
    const [mine, theirs] = [shownScore(m.entry.gameId, m.entry.score), shownScore(m.entry.gameId, m.theirScore)];
    return mine === null || theirs === null ? null : t('games.together.score', { me: formatNumber(mine), other: formatNumber(theirs) });
  };
  const outcome = (m: TogetherMatch) => ({
    me: <Badge label={t('games.together.youWon')} tone="live" />,
    other: <Badge label={t('games.together.theyWon')} tone="danger" />,
    together: <Badge label={t('games.together.together')} tone="primary" />,
    draw: <Badge label={t('games.results.draw')} />,
  })[m.versus];
  const open = (m: TogetherMatch) => {
    keep(m.entry);
    router.push(ROUTES.gameResult(m.entry.sessionId));
  };

  return (
    <Screen refreshing={summary.isRefetching} onRefresh={refresh}>
      <Stack.Screen options={{ headerRight: s.points === null ? undefined : () => <IconButton icon="help" label={t('games.bond.rulesTitle')} onPress={() => setRules(true)} /> }} />
      <Card>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Avatar name={name} uri={s.user?.avatarUrl ?? null} userId={userId} size={72} />
          <Text variant="caption" tone="secondary" numberOfLines={1}>{name}</Text>
          <Text variant="display" accessibilityLabel={t('games.together.tally', { me: s.aheadMe, other: s.aheadOther, name })}>{`${formatNumber(s.aheadMe)} – ${formatNumber(s.aheadOther)}`}</Text>
          <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
            {[t('games.together.count', { count: s.count }), s.together > 0 ? t('games.together.wonTogether', { count: s.together }) : null, s.draws > 0 ? t('games.together.draws', { count: s.draws }) : null].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </Card>
      {s.points === null ? null : <Card onPress={() => setRules(true)} accessibilityLabel={t('games.bond.rulesTitle')}><BondView points={s.points} /></Card>}

      {s.count === 0 ? (
        <EmptyState icon="gamepad" title={t('games.together.empty')} description={t('games.together.emptyText')} actionLabel={t('games.together.pick')} onAction={() => router.push(ROUTES.games)} />
      ) : (
        <>
          <ListGroup title={t('games.together.byGame')}>
            {(allGames ? s.games : s.games.slice(0, SHOWN)).map((g) => (
              <ListRow key={g.gameId} leading={<GameThumb gameId={g.gameId} size={48} />} title={gameName(g.gameId)} subtitle={tally(g)} value={t('games.together.count', { count: g.count })} />
            ))}
          </ListGroup>
          {!allGames && s.games.length > SHOWN ? <Button label={t('games.together.allGames', { count: s.games.length })} variant="secondary" compact onPress={() => setAllGames(true)} /> : null}
          {matches.isPending ? <LoadingState layout="list" count={3} /> : null}
          {matches.isError ? <Notice tone="error" message={matches.error.message} /> : null}
          {matches.data?.length ? (
            <ListGroup title={t('games.together.matches')}>
              {matches.data.map((m) => (
                <ListRow
                  key={m.entry.sessionId}
                  leading={<GameThumb gameId={m.entry.gameId} size={48} />}
                  title={gameName(m.entry.gameId)}
                  subtitle={[formatDate(m.entry.playedAt, 'medium'), scores(m)].filter((x) => x !== null).join(' · ')}
                  trailing={
                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                      {outcome(m)}
                      {m.points ? <Text variant="caption" tone="secondary">{t('games.bond.gain', { points: formatNumber(m.points) })}</Text> : null}
                    </View>
                  }
                  onPress={() => open(m)}
                />
              ))}
            </ListGroup>
          ) : null}
          <LoadMore query={matches} />
        </>
      )}
      <BondRulesSheet visible={rules} points={s.points ?? 0} onClose={() => setRules(false)} />
    </Screen>
  );
}
