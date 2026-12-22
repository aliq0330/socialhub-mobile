import { router } from 'expo-router';
import type { ComponentType, ReactNode } from 'react';
import { Pressable, ScrollView, Share, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { SessionRewardFeedback } from '@/features/rewards';
import { DAILY_GAME_CAP } from '@/features/rewards/public';
import { Avatar, Button, Card, Icon, LookArt, Notice, Text } from '@/shared/components';
import { withAlpha } from '@/shared/utils/color';

import { useGameReward } from '../hooks/gameQueries';
import { formatClock } from '../engine/sync';
import type { RoomSnapshot } from '../engine/types';
import { gameName, personName } from '../labels';
import { gamesService } from '../services';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  header: { backgroundColor: t.colors.lobby, overflow: 'hidden' as const, paddingHorizontal: t.layout.screenPadding, alignItems: 'center' as const, gap: 4 },
  closeRow: { alignSelf: 'stretch' as const, marginLeft: -8 },
  closeHit: { width: 44, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const },
  podium: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 12, marginTop: 18 },
  place: { alignItems: 'center' as const, gap: 6 },
  body: { paddingHorizontal: t.layout.screenPadding, paddingTop: 18, paddingBottom: t.spacing.xl, gap: 16 },
  tableRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, paddingVertical: 11 },
  rank: { width: 16 },
  name: { flex: 1, minWidth: 0 },
  pts: { minWidth: 56, textAlign: 'right' as const },
  rewardRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 14, padding: 14, paddingHorizontal: 16, borderRadius: t.radius.xl, backgroundColor: t.colors.surfaceSecondary },
  rewardIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: t.colors.primarySoft, alignItems: 'center' as const, justifyContent: 'center' as const },
  rewardBody: { flex: 1, gap: 2 },
  extra: { gap: t.spacing.md },
  bar: { flexDirection: 'row' as const, gap: 10, paddingTop: 12, paddingHorizontal: t.layout.screenPadding, backgroundColor: t.colors.background },
});

type Run = <T>(call: () => Promise<{ ok: true; value: T } | { ok: false; error: { code: string; message: string } }>) => Promise<T | undefined>;

/** Final results as written once by the server (`game_results`): rank, score, win/draw/loss. */
export function ResultsView({ snapshot, me, run, busy, Extra }: { snapshot: RoomSnapshot; me: string | null; run: Run; busy: boolean; Extra?: ComponentType<{ snapshot: RoomSnapshot; me: string | null }> }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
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

  // Where the header already has the accent colour (Memory: cobalt on cobalt) the winner stands on the header's ink instead.
  const gold = colors.primary === colors.lobby ? { block: colors.onLobby, ink: colors.lobby } : { block: colors.primary, ink: colors.onPrimary };
  const place = (rank: 1 | 2 | 3): ReactNode => {
    const r = results.find((x) => x.rank === rank) ?? results[rank - 1];
    if (!r || (rank !== 1 && results.length < rank)) return null;
    const p = byId.get(r.userId);
    const ring = rank === 1 ? 76 : rank === 2 ? 60 : 56;
    const ringColor = rank === 1 ? gold.block : rank === 2 ? withAlpha(colors.onLobby, 0.75) : withAlpha(colors.onLobbyDim, 0.55);
    const w = rank === 1 ? 100 : 92;
    const h = rank === 1 ? 100 : rank === 2 ? 70 : 52;
    const block: ViewStyle = {
      width: w,
      height: h,
      borderTopLeftRadius: 12,
      borderTopRightRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: rank === 1 ? gold.block : withAlpha(colors.onLobby, rank === 2 ? 0.16 : 0.1),
    };
    return (
      <View key={rank} style={[styles.place, { width: w }]}>
        <View style={{ width: ring, height: ring, borderRadius: ring / 2, borderWidth: 3, borderColor: ringColor, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          <Avatar name={personName(p)} uri={p?.avatarUrl ?? null} size={ring - 6} />
        </View>
        <Text variant="captionStrong" numberOfLines={1} style={{ color: colors.onLobby, fontSize: rank === 1 ? 14 : 13 }}>{personName(p)}</Text>
        {/* Opaque under the tint: the artwork's line must not run through the numbers. */}
        <View style={{ backgroundColor: colors.lobby, borderTopLeftRadius: 12, borderTopRightRadius: 12 }}>
          <View style={block}>
            <Text variant="title" style={{ color: rank === 1 ? gold.ink : colors.onLobby, fontSize: rank === 1 ? 26 : rank === 2 ? 22 : 20, fontWeight: '800' }}>{rank}</Text>
          </View>
        </View>
      </View>
    );
  };

  const headline = draw ? t('games.results.draw') : winners[0] ? t('games.results.won', { name: personName(byId.get(winners[0].userId)) }) : t('games.results.title');

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <LookArt quiet />
        <View style={styles.closeRow}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('games.results.backToGames')} onPress={() => router.replace(ROUTES.games)} style={styles.closeHit}>
            <Icon name="close" size={22} color={colors.onLobby} />
          </Pressable>
        </View>
        <Text variant="overline" style={{ color: colors.onLobbyDim, fontSize: 13 }}>{t('games.results.over', { game: gameName(room.gameId) })}</Text>
        <Text variant="display" style={{ color: colors.onLobby, fontSize: 28, lineHeight: 34, letterSpacing: -0.6, textAlign: 'center' }} numberOfLines={2}>{headline}</Text>
        <Text variant="caption" style={{ color: colors.onLobbyDim }}>{t('games.results.duration', { time: formatClock(duration) })}</Text>
        <View style={styles.podium}>
          {place(2)}
          {place(1)}
          {place(3)}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {Extra ? <View style={styles.extra}><Extra snapshot={snapshot} me={me} /></View> : null}
        <Card padded={false}>
          <View style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
            {results.map((r, i) => {
              const p = byId.get(r.userId);
              const label = r.userId === me ? `${personName(p)} (${t('games.results.you').toLowerCase()})` : personName(p);
              return (
                <View key={r.userId} style={[styles.tableRow, i < results.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
                  <Text variant="captionStrong" tone="muted" style={styles.rank}>{r.rank}</Text>
                  <View style={styles.name}>
                    <Text variant="bodyStrong" numberOfLines={1}>{label}</Text>
                    {r.left ? <Text variant="caption" tone="muted">{t('games.results.leftGame')}</Text> : null}
                  </View>
                  <Text variant="bodyStrong" style={styles.pts}>{t('games.results.points', { count: r.score })}</Text>
                </View>
              );
            })}
          </View>
        </Card>
        {reward ? (
          <View style={styles.rewardRow}>
            <View style={styles.rewardIcon}><Icon name="star" size={22} color={colors.primaryInk} /></View>
            <View style={styles.rewardBody}>
              {reward.capped ? (
                <Text variant="caption" tone="secondary">{t('games.results.reward.capped', { cap: DAILY_GAME_CAP })}</Text>
              ) : (
                <Text variant="bodyStrong">{t('games.results.reward.amounts', { xp: formatNumber(reward.xp), coins: formatNumber(reward.coins) })}</Text>
              )}
              <Text variant="caption" tone="secondary">{reward.firstToday && !reward.capped ? t('games.results.reward.firstToday') : t('games.results.reward.where')}</Text>
            </View>
          </View>
        ) : null}
        {reward && session?.id ? <SessionRewardFeedback sessionId={session.id} /> : null}
        {mine ? <Button label={t('games.results.share')} icon="share-outline" variant="ghost" onPress={share} /> : null}
        <Button label={t('games.results.challenge')} icon="people-outline" variant="ghost" onPress={() => router.push(ROUTES.gameNew(room.gameId))} />
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) + 10 }]}>
        <View style={{ flex: 1 }}>
          <Button label={t('games.results.backToGames')} variant="secondary" fullWidth onPress={() => router.replace(ROUTES.games)} />
        </View>
        <View style={{ flex: 1 }}>
          {isHost ? (
            <Button label={t('games.results.playAgain')} fullWidth loading={busy} onPress={() => void run(() => gamesService.rematch(room.id))} />
          ) : (
            <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{t('games.results.waitRematch')}</Text>
          )}
        </View>
      </View>
    </View>
  );
}
