import { View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useGameCareer } from '@/features/rewards';
import { Avatar, Badge, Card, IconBox, ProgressBar, Text } from '@/shared/components';

const createStyles = (t: Theme) => ({
  head: { alignItems: 'center' as const },
  title: { fontSize: 32, lineHeight: 40, textAlign: 'center' as const },
  podium: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 8, marginTop: 10 },
  place: { flex: 1, minWidth: 0, alignItems: 'center' as const, gap: 6 },
  block: { width: '100%' as const, borderTopLeftRadius: 22, borderTopRightRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const },
  rank: { fontSize: 24, lineHeight: 30, fontWeight: '800' as const },
  rewardRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, minHeight: 56, marginBottom: 6 },
  grow: { flex: 1, minWidth: 0 },
  note: { color: t.colors.textSecondary },
});

export interface PodiumEntry {
  userId: string;
  name: string;
  avatarUrl: string | null;
  score: number;
  rank: number;
  isMe: boolean;
}

/** The headline of a finished game. */
export function ResultHeading({ title, subtitle }: { title: string; subtitle: string }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.head}>
      <Text variant="display" accessibilityRole="header" style={styles.title}>{title}</Text>
      <Text variant="body" tone="secondary" style={{ fontSize: 13 }}>{subtitle}</Text>
    </View>
  );
}

const HEIGHTS = [130, 90, 64];

/** The first three, the winner in the middle on the tallest block. `entries` are in rank order. */
export function Podium({ entries }: { entries: readonly PodiumEntry[] }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const order = [1, 0, 2].filter((i) => i < entries.length);
  return (
    <View style={styles.podium}>
      {order.map((i) => {
        const e = entries[i]!;
        const first = i === 0;
        return (
          <View key={e.userId} style={styles.place} accessibilityLabel={`${e.rank}. ${e.name}: ${t('games.results.points', { count: e.score })}`}>
            <Avatar name={e.name} uri={e.avatarUrl} userId={e.userId} size={56} ring={e.isMe} />
            <Text variant="captionStrong" numberOfLines={1}>{e.name}</Text>
            <View style={[styles.block, { height: HEIGHTS[i], backgroundColor: first ? colors.primary : colors.surfaceSecondary }]}>
              <Text variant="title" tone={first ? 'onPrimary' : 'primary'} style={styles.rank}>{e.rank}</Text>
              <Text variant="caption" tone={first ? 'onPrimary' : 'primary'} style={{ fontSize: 11 }}>{formatNumber(e.score)}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** What the server booked for this game, with my progress towards the next level of it. */
export function RewardSummary({ gameId, xp, coins, capped, note }: { gameId: string; xp: number; coins: number; capped: boolean; note?: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const progress = useGameCareer(gameId).data?.progress;
  const span = progress?.nextLevelXp != null ? progress.nextLevelXp - progress.levelXp : 0;
  const value = progress ? (span > 0 ? (progress.xp - progress.levelXp) / span : 1) : 0;
  return (
    <Card>
      <View style={styles.rewardRow}>
        <IconBox icon="coin" color={colors.covers.coin} />
        <View style={styles.grow}>
          <Text variant="bodyStrong">{t('games.results.reward.title')}</Text>
          <Text variant="caption" tone="secondary">
            {capped ? (note ?? '') : t('games.results.reward.amounts', { xp: formatNumber(xp), coins: formatNumber(coins) })}
          </Text>
        </View>
        {capped ? null : (
          <View>
            <Badge label={t('games.results.reward.earned')} tone="live" />
          </View>
        )}
      </View>
      {progress ? (
        <View accessibilityLabel={t('games.results.reward.progress')}>
          <ProgressBar value={value} height={8} />
        </View>
      ) : null}
    </Card>
  );
}
