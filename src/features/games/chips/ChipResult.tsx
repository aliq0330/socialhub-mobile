import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useReducedMotion, ZoomIn } from 'react-native-reanimated';

import { formatNumber, useT } from '@/core/i18n';
import { Card, Text } from '@/shared/components';

import { gameKeys } from '../hooks/gameQueries';

import { ChipPile } from './ChipCoin';
import { FreeChips } from './FreeChips';
import { signed } from './ChipsCard';
import { useStakeRank } from './StakeBanner';
import { useChipMatch, useChips } from './useChips';

/** What a chip table paid: my own number large, everybody else's below, my new balance. Nothing for a friendly match. */
export function ChipResult({ gameId, matchId, stake, me, nameOf }: { gameId: string; matchId: string | null; stake: number; me: string | null; nameOf: (userId: string) => string }) {
  const t = useT();
  const client = useQueryClient();
  const reduce = useReducedMotion();
  const rank = useStakeRank(gameId, stake);
  const match = useChipMatch(matchId, stake > 0).data ?? null;
  const chips = useChips(gameId).data ?? null;
  const done = match !== null && match.status !== 'held';
  // The pot is paid: the balance everywhere else is an old one.
  useEffect(() => {
    if (done) void client.invalidateQueries({ queryKey: gameKeys.chips(gameId) });
  }, [done, client, gameId]);
  if (stake <= 0 || !match) return null;
  const mine = match.players.find((p) => p.userId === me);
  const line = !done ? t('chips.result.held')
    : match.status === 'refunded' ? t('chips.result.refunded')
    : !mine ? t('chips.play.pot', { n: formatNumber(match.pot) })
    : mine.net > 0 ? t('chips.result.won', { n: formatNumber(match.pot) })
    : mine.payout > 0 ? t('chips.result.back')
    : t('chips.result.lost');
  const others = match.players.filter((p) => p.userId !== me);
  return (
    <Card style={{ padding: 14, gap: 12 }}>
      <View accessible accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Animated.View key={done ? 'paid' : 'held'} entering={reduce || !done ? undefined : ZoomIn.springify().damping(11)}>
          <ChipPile gameId={gameId} size={46} rank={rank} count={mine && mine.net > 0 ? 4 : mine && mine.payout > 0 ? 2 : 1} />
        </Animated.View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text variant="heading" numberOfLines={1} adjustsFontSizeToFit tone={done && mine && mine.net > 0 ? 'success' : 'primary'} style={{ fontVariant: ['tabular-nums'] }}>
            {done && mine ? t('chips.amount', { n: signed(mine.net) }) : t('chips.result.title')}
          </Text>
          <Text variant="caption" tone="secondary">{line}</Text>
        </View>
      </View>
      {done && others.length > 0 ? (
        <View style={{ gap: 6 }}>
          {others.map((p) => (
            <View key={p.userId} accessible style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
              <Text variant="caption" numberOfLines={1} style={{ flex: 1 }}>{nameOf(p.userId)}</Text>
              <Text variant="captionStrong" tone={p.net > 0 ? 'success' : 'secondary'} style={{ fontVariant: ['tabular-nums'] }}>{signed(p.net)}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {done && mine && chips ? <Text variant="captionStrong">{t('chips.result.balance', { n: formatNumber(chips.balance) })}</Text> : null}
      {done && mine ? <FreeChips gameId={gameId} /> : null}
    </Card>
  );
}
