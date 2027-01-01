import { LinearGradient } from 'expo-linear-gradient';
import { Image, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion, ZoomIn } from 'react-native-reanimated';

import { ART } from '@/core/art';
import { formatNumber, useT } from '@/core/i18n';
import { displayText, useGameLook, useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { useGameCareer, useWorn } from '@/features/rewards';
import { Avatar, Card, Confetti, Lettering, LookArt, Notice, ProgressBar, Rays, Text } from '@/shared/components';

import { VictoryEffect } from '../shop/VictoryEffect';
import { victoryShow } from '../shop/victory';

const createStyles = (t: Theme) => ({
  head: { alignItems: 'center' as const },
  mascot: { width: 132, height: 132, alignSelf: 'center' as const, marginBottom: -4 },
  title: { fontSize: 36, lineHeight: 46, textAlign: 'center' as const },
  podium: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 8, marginTop: 14 },
  crown: { width: 54, height: 54, marginBottom: -22, zIndex: 1 },
  fill: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 },
  place: { flex: 1, minWidth: 0, alignItems: 'center' as const, gap: 6 },
  block: { width: '100%' as const, borderTopLeftRadius: 22, borderTopRightRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const },
  under: { width: '100%' as const, borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' as const },
  rank: { fontSize: 24, lineHeight: 30, ...displayText(t) },
  prize: { flex: 1, minWidth: 0, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, padding: 10 },
  prizeArt: { width: 46, height: 46 },
  grow: { flex: 1, minWidth: 0 },
  stage: { borderRadius: t.radius.xl, overflow: 'hidden' as const, paddingTop: 16, paddingHorizontal: 12 },
});

export interface PodiumEntry {
  userId: string;
  name: string;
  avatarUrl: string | null;
  /** Null: not known, and not shown. */
  score: number | null;
  rank: number;
  isMe: boolean;
}

/** The headline of a finished game: poster letters in the app, the game's own typeface inside its look. */
export function ResultHeading({ title, subtitle, win }: { title: string; subtitle: string; win?: boolean }) {
  const styles = useStyles(createStyles);
  const { colors, isDark } = useTheme();
  const inLook = useGameLook() !== null;
  return (
    <View style={styles.head}>
      {inLook ? (
        <Text variant="display" accessibilityRole="header" numberOfLines={2} adjustsFontSizeToFit style={[styles.title, { color: colors.onLobby }]}>{title}</Text>
      ) : (
        <Lettering size={38} color={win ? colors.medals[0].top : colors.onAccent} edge={isDark ? colors.quickMatch.edge : colors.quickMatch.bottom}>{title}</Lettering>
      )}
      <Text variant="bodyStrong" style={{ fontSize: 13, color: inLook ? colors.onLobbyDim : colors.textSecondary }}>{subtitle}</Text>
    </View>
  );
}

/** Headline and podium of a finished match, with rays behind them and paper falling when I won; inside a game's look they stand on the game's own stage. */
export function ResultStage({ title, subtitle, entries }: { title: string; subtitle: string; entries: readonly PodiumEntry[] }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const look = useGameLook();
  const reduce = useReducedMotion();
  const win = entries.some((e) => e.isMe && e.rank === 1);
  const { victory } = useWorn(look?.id ?? '');
  const show = look ? victoryShow(look.id, victory) : null;
  return (
    <View style={[styles.stage, look ? { backgroundColor: colors.lobby } : null]}>
      <Rays color={look ? colors.onLobby : colors.onAccent} opacity={win ? (look ? 0.1 : 0.2) : (look ? 0.05 : 0.1)} fade={!look} />
      {look ? <LookArt quiet /> : null}
      {win ? <Animated.Image entering={reduce ? undefined : ZoomIn.springify().damping(9)} source={ART.catpaWin} accessibilityIgnoresInvertColors style={styles.mascot} /> : null}
      <ResultHeading title={title} subtitle={subtitle} win={win} />
      <Podium entries={entries} />
      {win && show ? <VictoryEffect show={show} run={1} /> : null}
      {win && !show ? <Confetti colors={[colors.primary, colors.medals[0].top, colors.badge, colors.accents[1], colors.accents[2], colors.onAccent]} /> : null}
    </View>
  );
}

const HEIGHTS = [130, 90, 64];

/** The first three, the winner in the middle on the tallest block, under a crown. `entries` are in rank order. */
export function Podium({ entries }: { entries: readonly PodiumEntry[] }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const inLook = useGameLook() !== null;
  // Where the block behind the podium already has the accent colour (Memory: cobalt on cobalt) the winner stands on its ink instead.
  const gold = colors.primary === colors.lobby ? { block: colors.onLobby, ink: colors.lobby } : { block: colors.primary, ink: colors.onPrimary };
  const onStage = inLook ? { color: colors.onLobby } : null;
  const order = [1, 0, 2].filter((i) => i < entries.length);
  return (
    <View style={styles.podium}>
      {order.map((i) => {
        const e = entries[i]!;
        const first = i === 0;
        const medal = colors.medals[i as 0 | 1 | 2];
        const ink = !inLook ? colors.onMedal : first ? gold.ink : colors.onLobby;
        return (
          // Third, second, then the winner.
          <Animated.View key={e.userId} entering={reduce ? undefined : FadeInDown.delay((entries.length - 1 - i) * 220).duration(420)} style={styles.place} accessibilityLabel={`${e.rank}. ${e.name}${e.score === null ? '' : `: ${t('games.results.points', { count: e.score })}`}`}>
            {e.rank === 1 ? <Image source={ART.crown} accessibilityIgnoresInvertColors style={styles.crown} /> : null}
            {/* A circle in the stage's own colour would vanish: everybody gets an edge there. */}
            <View style={{ borderRadius: 40, borderWidth: 3, borderColor: inLook ? withAlpha(colors.onLobby, e.isMe ? 1 : 0.5) : medal.bottom }}>
              <Avatar name={e.name} uri={e.avatarUrl} userId={e.userId} size={first ? 68 : 56} ring={e.isMe} />
            </View>
            <Text variant="captionStrong" numberOfLines={1} style={onStage}>{e.name}</Text>
            {/* Opaque under the tint: the artwork must not run through the numbers. */}
            <View style={[styles.under, inLook ? { backgroundColor: colors.lobby } : null]}>
              <View style={[styles.block, { height: HEIGHTS[i], backgroundColor: !inLook ? medal.bottom : first ? gold.block : colors.lobbyWell }]}>
                {inLook ? null : <LinearGradient colors={[medal.top, medal.bottom]} style={styles.fill} />}
                <LinearGradient pointerEvents="none" colors={[colors.shine, withAlpha(colors.onAccent, 0)]} style={[styles.fill, { bottom: undefined, height: 26 }]} />
                <Text variant="title" style={[styles.rank, { color: ink }]}>{e.rank}</Text>
                {e.score === null ? null : <Text variant="captionStrong" style={{ fontSize: 12, color: ink }}>{formatNumber(e.score)}</Text>}
              </View>
            </View>
          </Animated.View>
        );
      })}
    </View>
  );
}

/** What the server booked for this game, with my progress towards the next level of it. */
export function RewardSummary({ gameId, xp, coins, capped, note, hint }: { gameId: string; xp: number; coins: number; capped: boolean; note?: string; /** Why the coins are fewer than usual. */ hint?: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const progress = useGameCareer(gameId).data?.progress;
  const span = progress?.nextLevelXp != null ? progress.nextLevelXp - progress.levelXp : 0;
  const value = progress ? (span > 0 ? (progress.xp - progress.levelXp) / span : 1) : 0;
  return (
    <View style={{ gap: 12 }}>
      {capped ? (
        <Notice tone="info" message={note ?? ''} />
      ) : (
        <View style={{ flexDirection: 'row', gap: 10 }} accessible accessibilityLabel={`${t('games.results.reward.title')}: ${t('games.results.reward.amounts', { xp: formatNumber(xp), coins: formatNumber(coins) })}`}>
          <Card style={styles.prize}>
            <Image source={ART.coins} accessibilityIgnoresInvertColors style={styles.prizeArt} />
            <Text variant="heading" numberOfLines={1} adjustsFontSizeToFit style={styles.grow}>{`+${formatNumber(coins)}`}</Text>
          </Card>
          <Card style={styles.prize}>
            <Image source={ART.bolt} accessibilityIgnoresInvertColors style={styles.prizeArt} />
            <Text variant="heading" numberOfLines={1} adjustsFontSizeToFit style={styles.grow}>{t('rewards.feedback.xp', { xp: formatNumber(xp) })}</Text>
          </Card>
        </View>
      )}
      {hint && !capped ? <Text variant="caption" tone="secondary">{hint}</Text> : null}
      {progress ? (
        <View accessibilityLabel={t('games.results.reward.progress')} style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text variant="captionStrong">{t('rewards.economy.levelValue', { level: progress.level })}</Text>
            {progress.nextLevelXp != null ? <Text variant="caption" tone="secondary">{t('rewards.center.xpOf', { xp: formatNumber(progress.xp), next: formatNumber(progress.nextLevelXp) })}</Text> : null}
          </View>
          <ProgressBar value={value} height={12} />
        </View>
      ) : null}
    </View>
  );
}
