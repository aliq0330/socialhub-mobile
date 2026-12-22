import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useAchievementProgress, useEconomyLabels } from '@/features/rewards';
import type { EconomyItem } from '@/features/rewards/public';
import { Badge, Card, ErrorState, Icon, LoadingState, ProgressBar, SectionHeader, Text, type IconName } from '@/shared/components';

import { SkinArt, tileGround } from './SkinArt';
import { valueOf } from './shelf';
import { Coins } from './ShopTile';

function Thumb({ item, width = 84 }: { item: EconomyItem; width?: number }) {
  return (
    <LinearGradient colors={tileGround(item.rarity)} style={{ width, height: width * 0.75, borderRadius: 12, overflow: 'hidden' }}>
      <SkinArt gameId={item.gameId} slot={item.slot} value={valueOf(item)} rarity={item.rarity} width={width} />
    </LinearGradient>
  );
}

/** What playing gives without a coin: the looks and titles of the levels, then every achievement with its prize. The server unlocks all of it. */
export function RewardRoad({ gameId, items, level, onOpen }: { gameId: string; items: readonly EconomyItem[]; level: number; onOpen: (id: string) => void }) {
  const t = useT();
  const { colors } = useTheme();
  const labels = useEconomyLabels();
  const q = useAchievementProgress(gameId);
  const steps = items.flatMap((i) => i.rules.filter((r) => r.kind === 'level').map((r) => ({ item: i, level: r.level ?? 1 }))).sort((a, b) => a.level - b.level);
  const prize = (id: string) => items.find((i) => i.rules.some((r) => r.kind === 'achievement' && r.ref === id));
  return (
    <View style={{ gap: 12 }}>
      {steps.length > 0 ? <SectionHeader flush title={t('gameShop.roadTitle')} /> : null}
      {steps.map(({ item, level: at }) => {
        const reached = item.owned || level >= at;
        return (
          <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${t('gameShop.roadLevel', { level: at })}: ${labels.item(item.id)}`} onPress={() => onOpen(item.id)}>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10 }}>
              <Thumb item={item} />
              <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
                <Text variant="captionStrong" tone="secondary">{t('gameShop.roadLevel', { level: at })}</Text>
                <Text variant="bodyStrong" numberOfLines={1}>{labels.item(item.id)}</Text>
                {reached ? null : <ProgressBar value={Math.min(1, level / at)} height={8} />}
              </View>
              {reached ? <Badge label={t('gameShop.roadReached')} tone="live" /> : <Icon name="lock" size={20} tone="secondary" />}
            </Card>
          </Pressable>
        );
      })}
      {q.isPending ? <LoadingState layout="list" count={3} /> : null}
      {q.isError ? <ErrorState message={q.error.message} onRetry={() => void q.refetch()} /> : null}
      {(q.data ?? []).length > 0 ? <SectionHeader flush title={t('gameShop.roadAchievements')} /> : null}
      {(q.data ?? []).map((a) => {
        const done = a.unlockedAt !== null;
        const item = prize(a.id);
        return (
          <Card key={a.id} onPress={item ? () => onOpen(item.id) : undefined} accessibilityLabel={`${labels.achievementTitle(a.id)}. ${labels.achievementDescription(a.id)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10 }}>
            {item ? <Thumb item={item} width={72} /> : (
              <View style={{ width: 72, height: 54, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? colors.primarySoft : colors.surfaceSecondary }}>
                <Icon name={a.icon as IconName} size={26} color={done ? colors.primaryInk : colors.textSecondary} />
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text variant="bodyStrong" numberOfLines={1}>{labels.achievementTitle(a.id)}</Text>
              <Text variant="caption" tone="secondary" numberOfLines={2}>{labels.achievementDescription(a.id)}</Text>
              {done ? <Text variant="captionStrong" tone="success">{t('rewards.achievementsList.unlocked')}</Text> : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ flex: 1 }}><ProgressBar value={Math.min(1, a.progress / Math.max(1, a.goal))} height={8} /></View>
                  <Text variant="captionStrong" style={{ fontVariant: ['tabular-nums'] }}>{`${formatNumber(Math.min(a.progress, a.goal))}/${formatNumber(a.goal)}`}</Text>
                </View>
              )}
            </View>
            {a.rewardCoins > 0 ? <Coins value={a.rewardCoins} size={16} /> : null}
          </Card>
        );
      })}
    </View>
  );
}
