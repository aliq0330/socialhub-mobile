import { router } from 'expo-router';
import { Share, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { SessionRewardFeedback } from '@/features/rewards';
import { DAILY_GAME_CAP } from '@/features/rewards/public';
import { Avatar, Badge, Button, Card, Notice, Text } from '@/shared/components';

import { useGameReward } from '../hooks/gameQueries';
import { formatClock } from '../engine/sync';
import type { RoomSnapshot } from '../engine/types';
import { OUTCOME_LABEL, gameName, personName } from '../labels';
import { gamesService } from '../services';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.lg },
  inner: { gap: t.spacing.md },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, minHeight: 44 },
  name: { flex: 1, gap: t.spacing.xxs },
  actions: { gap: t.spacing.sm },
  reward: { gap: t.spacing.sm, paddingTop: t.spacing.sm, borderTopWidth: 1, borderTopColor: t.colors.border },
});

type Run = <T>(call: () => Promise<{ ok: true; value: T } | { ok: false; error: { code: string; message: string } }>) => Promise<T | undefined>;

/** Final results as written once by the server (`game_results`): rank, score, win/draw/loss. */
export function ResultsView({ snapshot, me, run, busy }: { snapshot: RoomSnapshot; me: string | null; run: Run; busy: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { room, session } = snapshot;
  const players = session?.players ?? [];
  const byId = new Map(players.map((p) => [p.id, p]));
  const results = [...snapshot.results].sort((a, b) => a.rank - b.rank);
  const winners = results.filter((r) => r.rank === 1 && r.outcome !== 'loss');
  const draw = winners.length > 1 || results.some((r) => r.outcome === 'draw');
  const mine = results.find((r) => r.userId === me);
  const isHost = me === room.hostId;
  const duration = results[0]?.durationSeconds ?? 0;
  const reward = useGameReward(mine ? session?.id : null).data ?? null;

  const share = () => {
    if (!mine) return;
    void Share.share({ message: t('games.results.shareText', { score: mine.score, rank: mine.rank, game: gameName(room.gameId) }) });
  };

  return (
    <View style={styles.gap}>
      <Card>
        <View style={styles.inner}>
          <Text variant="title">{t('games.results.title')}</Text>
          {draw ? <Text variant="subheading">{t('games.results.draw')}</Text> : winners[0] ? <Text variant="subheading">{t('games.results.winner', { name: personName(byId.get(winners[0].userId)) })}</Text> : null}
          <Text variant="caption" tone="secondary">{t('games.results.duration', { time: formatClock(duration) })}</Text>
          {results.map((r) => {
            const p = byId.get(r.userId);
            return (
              <View key={r.userId} style={styles.row}>
                <Text variant="bodyStrong">{t('games.results.rank', { rank: r.rank })}</Text>
                <Avatar name={personName(p)} uri={p?.avatarUrl ?? null} size={32} />
                <View style={styles.name}>
                  <Text variant={r.userId === me ? 'bodyStrong' : 'body'} numberOfLines={1}>{r.userId === me ? `${personName(p)} (${t('games.results.you')})` : personName(p)}</Text>
                  {r.left ? <Text variant="caption" tone="muted">{t('games.results.leftGame')}</Text> : null}
                </View>
                <Badge label={OUTCOME_LABEL[r.outcome]} tone={r.outcome === 'win' ? 'primary' : r.outcome === 'draw' ? 'info' : 'neutral'} />
                <Text variant="bodyStrong">{t('games.results.points', { count: r.score })}</Text>
              </View>
            );
          })}
          {reward ? (
            <View style={styles.reward}>
              <Text variant="subheading">{t('games.results.reward.title')}</Text>
              {reward.capped ? (
                <Notice tone="info" message={t('games.results.reward.capped', { cap: DAILY_GAME_CAP })} />
              ) : (
                <Text variant="bodyStrong">{t('games.results.reward.amounts', { xp: formatNumber(reward.xp), coins: formatNumber(reward.coins) })}</Text>
              )}
              {reward.firstToday && !reward.capped ? <Text variant="caption" tone="secondary">{t('games.results.reward.firstToday')}</Text> : null}
              <Text variant="caption" tone="muted">{t('games.results.reward.where')}</Text>
            </View>
          ) : null}
          {reward && session?.id ? <SessionRewardFeedback sessionId={session.id} /> : null}
        </View>
      </Card>
      <View style={styles.actions}>
        {isHost ? <Button label={t('games.results.playAgain')} icon="refresh" loading={busy} onPress={() => void run(() => gamesService.rematch(room.id))} /> : <Text variant="body" tone="secondary">{t('games.results.waitRematch')}</Text>}
        {mine ? <Button label={t('games.results.share')} icon="share-outline" variant="secondary" onPress={share} /> : null}
        <Button label={t('games.results.challenge')} icon="people-outline" variant="secondary" onPress={() => router.push(ROUTES.gameNew(room.gameId))} />
        <Button label={t('games.results.backToGames')} variant="ghost" onPress={() => router.replace(ROUTES.games)} />
      </View>
    </View>
  );
}
