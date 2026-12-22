import { LinearGradient } from 'expo-linear-gradient';
import { memo } from 'react';
import { Image, Pressable, View } from 'react-native';

import { ART } from '@/core/art';
import { formatNumber, useT } from '@/core/i18n';
import { useTheme, withAlpha } from '@/core/theme';
import { useEconomyLabels } from '@/features/rewards';
import { coinRule, type EconomyItem } from '@/features/rewards/public';
import { Icon, Text } from '@/shared/components';

import { SkinArt, tileGround } from './SkinArt';
import { valueOf } from './shelf';

/** The coin with a number: a price, a balance, a reward. */
export function Coins({ value, size = 18, color }: { value: number; size?: number; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Image source={ART.coin} accessibilityIgnoresInvertColors style={{ width: size * 1.25, height: size * 1.25 }} />
      <Text variant="bodyStrong" style={[{ fontSize: size * 0.86, lineHeight: size * 1.2, fontVariant: ['tabular-nums'] }, color ? { color } : null]}>{formatNumber(value)}</Text>
    </View>
  );
}

/** Why an item is mine or how it becomes mine, in two words. */
export function useItemState(): (item: EconomyItem, level: number) => string {
  const t = useT();
  const labels = useEconomyLabels();
  return (item, level) => {
    if (item.equipped) return t('gameShop.wearing');
    if (item.owned) return t('gameShop.owned');
    const coin = coinRule(item);
    if (item.listed && coin) return level < coin.minLevel ? t('gameShop.needsLevel', { level: coin.minLevel }) : t('rewards.rewardsSection.coins', { coins: formatNumber(coin.price) });
    const rule = item.rules[0];
    if (rule?.kind === 'level') return t('gameShop.needsLevel', { level: rule.level ?? 1 });
    if (rule?.kind === 'achievement') return labels.achievementTitle(rule.ref ?? '');
    if (rule?.kind === 'collection') return t('gameShop.setProgress', { owned: rule.current, total: rule.goal });
    return t('gameShop.earned');
  };
}

/** One thing on the shelf: its picture on the light of its rarity, its name, and its price or how to earn it. */
export const ShopTile = memo(function ShopTile({ item, level, coins, width, onPress }: { item: EconomyItem; level: number; coins: number; width: number; onPress: (id: string) => void }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const labels = useEconomyLabels();
  const state = useItemState()(item, level);
  const coin = (item.listed ? coinRule(item) : null) ?? null;
  const priced = !item.owned && coin !== null;
  const closed = priced && level < coin.minLevel;
  const inner = width - 12;
  const name = labels.item(item.id);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('gameShop.cardLabel', { name, rarity: labels.rarity(item.rarity), state })}
      onPress={() => onPress(item.id)}
      style={({ pressed }) => ({ width, padding: 6, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 2, borderColor: item.equipped ? colors.primary : 'transparent', borderBottomWidth: 4, borderBottomColor: item.equipped ? colors.primary : colors.edge, transform: pressed ? [{ translateY: 2 }] : [] })}
    >
      <LinearGradient colors={tileGround(item.rarity)} style={{ borderRadius: Math.max(4, radius.lg - 6), overflow: 'hidden', alignItems: 'center' }}>
        <View style={{ opacity: item.owned || priced ? 1 : 0.82 }}><SkinArt gameId={item.gameId} slot={item.slot} value={valueOf(item)} rarity={item.rarity} width={inner} /></View>
        <LinearGradient pointerEvents="none" colors={[withAlpha(colors.onAccent, 0.2), withAlpha(colors.onAccent, 0)]} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 22 }} />
        {item.equipped || item.owned ? (
          <View style={{ position: 'absolute', right: 6, top: 6, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: item.equipped ? colors.primary : colors.surface }}>
            <Icon name="check" size={16} color={item.equipped ? colors.onPrimary : colors.text} />
          </View>
        ) : null}
        <View style={{ position: 'absolute', left: 6, bottom: 6, height: 20, borderRadius: 10, paddingHorizontal: 8, justifyContent: 'center', backgroundColor: withAlpha('#000000', 0.62) }}>
          <Text variant="captionStrong" style={{ fontSize: 10, lineHeight: 13, color: colors.onAccent }}>{labels.rarity(item.rarity)}</Text>
        </View>
      </LinearGradient>
      <View style={{ paddingHorizontal: 4, paddingTop: 7, paddingBottom: 3, gap: 3 }}>
        <Text variant="bodyStrong" numberOfLines={1} style={{ fontSize: 13, lineHeight: 18 }}>{name}</Text>
        <View style={{ height: 24, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          {priced ? (
            <>
              <Coins value={coin.price} size={16} color={coins >= coin.price && !closed ? colors.text : colors.textSecondary} />
              {closed ? <><View style={{ flex: 1 }} /><Icon name="lock" size={13} color={colors.textSecondary} /><Text variant="captionStrong" tone="secondary" numberOfLines={1} style={{ fontSize: 11 }}>{state}</Text></> : null}
            </>
          ) : (
            <>
              <Icon name={item.owned ? 'check-circle' : 'lock'} size={14} color={item.owned ? colors.success : colors.textSecondary} />
              <Text variant="captionStrong" tone="secondary" numberOfLines={1} style={{ flex: 1, fontSize: 12 }}>{state}</Text>
            </>
          )}
        </View>
      </View>
    </Pressable>
  );
});
