import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown, ZoomIn, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, useAnimatedStyle } from 'react-native-reanimated';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Badge, Card, Icon, Text } from '@/shared/components';

import { useEconomyLabels } from './economyLabels';
import { useSessionReward } from '../hooks/useEconomy';
import type { RewardFeedbackData } from '../types/economy';

const createStyles = (t: Theme) => ({
  card: { gap: t.spacing.md },
  line: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const },
  big: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.lg, flexWrap: 'wrap' as const },
  amount: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.xs },
  levelUp: { alignItems: 'center' as const, gap: t.spacing.xs, paddingVertical: t.spacing.sm, borderRadius: t.radius.lg, backgroundColor: t.colors.primarySoft },
});

/** The level badge pops (spring) when the level went up; with "reduce motion" on, it simply shows. */
function LevelUpBanner({ level, game }: { level: number; game: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const scale = useSharedValue(reduce ? 1 : 0.6);
  useEffect(() => {
    if (!reduce) scale.value = withDelay(250, withSequence(withSpring(1.15, { damping: 8 }), withSpring(1)));
  }, [reduce, scale]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={[styles.levelUp, pop]} accessibilityLiveRegion="polite">
      <Icon name="trending-up" size={28} color={colors.primary} />
      <Text variant="subheading">{t('rewards.feedback.levelUp', { game, level })}</Text>
    </Animated.View>
  );
}

/**
 * What a finished game gave me, after the server booked it: XP and coins (animated in), a level-up banner, new items and achievements.
 * Presentational: pass the data of `game_my_reward`; the numbers are the server's.
 */
export function RewardFeedbackView({ data }: { data: RewardFeedbackData }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const labels = useEconomyLabels();
  const reduce = useReducedMotion();
  const enter = (i: number) => (reduce ? undefined : FadeInDown.delay(120 * i).springify().damping(14));
  const gameLevelUp = data.levelAfter > data.levelBefore;
  const globalLevelUp = data.globalLevelAfter > data.globalLevelBefore;
  return (
    <Card style={styles.card}>
      <Text variant="subheading">{t('rewards.feedback.title')}</Text>
      {data.capped ? (
        <Text variant="caption" tone="secondary">{t('rewards.feedback.capped')}</Text>
      ) : (
        <View style={styles.big}>
          <Animated.View entering={enter(0)} style={styles.amount}>
            <Icon name="flash" size={20} />
            <Text variant="title">{t('rewards.feedback.xp', { xp: formatNumber(data.xp) })}</Text>
          </Animated.View>
          <Animated.View entering={enter(1)} style={styles.amount}>
            <Icon name="cash-outline" size={20} />
            <Text variant="title">{t('rewards.feedback.coins', { coins: formatNumber(data.coins) })}</Text>
          </Animated.View>
        </View>
      )}
      {data.multiplierPercent > 100 ? <Badge label={t('rewards.feedback.multiplier', { percent: data.multiplierPercent })} tone="warning" icon="sparkles" /> : null}
      {data.truncated ? <Text variant="caption" tone="muted">{t('rewards.feedback.truncated')}</Text> : null}
      {gameLevelUp ? <LevelUpBanner level={data.levelAfter} game={labels.scope(data.gameId)} /> : null}
      {globalLevelUp ? (
        <Animated.View entering={enter(2)} style={styles.line}>
          <Badge label={t('rewards.feedback.globalLevelUp', { level: data.globalLevelAfter })} tone="primary" icon="star" />
        </Animated.View>
      ) : null}
      {data.items.map((id, i) => (
        <Animated.View key={id} entering={reduce ? undefined : ZoomIn.delay(300 + 120 * i)} style={styles.line}>
          <Badge label={t('rewards.feedback.newItem', { item: labels.item(id) })} tone="info" icon="gift-outline" />
        </Animated.View>
      ))}
      {data.achievements.map((id, i) => (
        <Animated.View key={id} entering={reduce ? undefined : ZoomIn.delay(400 + 120 * i)} style={styles.line}>
          <Badge label={t('rewards.feedback.achievement', { title: labels.achievementTitle(id) })} tone="warning" icon="trophy-outline" />
        </Animated.View>
      ))}
    </Card>
  );
}

/** True when there is something beyond the plain XP / coins numbers (a level-up, a new item, an achievement, a multiplier). */
export function hasHighlights(d: RewardFeedbackData): boolean {
  return d.levelAfter > d.levelBefore || d.globalLevelAfter > d.globalLevelBefore || d.items.length > 0 || d.achievements.length > 0 || d.multiplierPercent > 100;
}

/**
 * The feedback of one finished session (reads the server's reward for it). The results screens already show XP and coins, so this card
 * appears only when there is something to celebrate; nothing while loading, signed out, or when nothing was booked.
 */
export function SessionRewardFeedback({ sessionId }: { sessionId: string | null | undefined }) {
  const q = useSessionReward(sessionId);
  if (!q.data || !hasHighlights(q.data)) return null;
  return <RewardFeedbackView data={q.data} />;
}
