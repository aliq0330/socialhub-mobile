import { memo } from 'react';
import { Pressable, View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useTheme, withAlpha } from '@/core/theme';
import { useEconomyLabels } from '@/features/rewards';
import { coinRule, type EconomyItem, type StoreOffers } from '@/features/rewards/public';
import { Icon, Text } from '@/shared/components';

import { OffSeal, PriceTag } from './PriceTag';
import { RARITY_INK, SkinArt } from './SkinArt';
import { priceOf, valueOf } from './shelf';
import { Studio } from './Studio';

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

/** One thing on the shelf: on its lit stage, its name, and its price or how to earn it. */
export const ShopTile = memo(function ShopTile({ item, game, level, coins, offers, width, onPress }: { /** Named in place of the rarity, on a page of all games. */ game?: string; item: EconomyItem; level: number; coins: number; offers?: StoreOffers | null; width: number; onPress: (id: string) => void }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const labels = useEconomyLabels();
  const state = useItemState()(item, level);
  const price = priceOf(item, offers);
  const closed = price !== null && level < price.minLevel;
  const name = labels.item(item.id);
  const [ink] = RARITY_INK[item.rarity];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('gameShop.cardLabel', { name, rarity: labels.rarity(item.rarity), state })}
      onPress={() => onPress(item.id)}
      style={({ pressed }) => ({ width, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: item.equipped ? colors.primary : colors.edge, transform: pressed ? [{ scale: 0.97 }] : [] })}
    >
      <Studio rarity={item.rarity} width={width - 2} height={(width - 2) * 0.78} radius={Math.max(4, radius.lg - 1)} dim={!item.owned && closed}>
        <SkinArt gameId={item.gameId} slot={item.slot} value={valueOf(item)} rarity={item.rarity} width={width - 4} />
      </Studio>
      {item.owned ? (
        <View style={{ position: 'absolute', right: 8, top: 8, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: item.equipped ? colors.primary : withAlpha('#000000', 0.6) }}>
          <Icon name="check" size={16} color={item.equipped ? colors.onPrimary : colors.onAccent} />
        </View>
      ) : price?.deal ? <View style={{ position: 'absolute', right: 8, top: 8 }}><OffSeal full={price.full} now={price.now} /></View> : null}
      <View style={{ paddingHorizontal: 11, paddingTop: 9, paddingBottom: 9, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <View style={{ width: 7, height: 7, borderRadius: 2, backgroundColor: ink, transform: [{ rotate: '45deg' }] }} />
          <Text variant="captionStrong" tone="secondary" numberOfLines={1} style={{ flexShrink: 1, fontSize: 11, lineHeight: 15 }}>{game ?? labels.rarity(item.rarity)}</Text>
        </View>
        <Text variant="bodyStrong" numberOfLines={1} style={{ fontSize: 14, lineHeight: 19 }}>{name}</Text>
        <View style={{ height: 26, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          {price ? (
            <>
              <PriceTag price={price} size={16} color={coins >= price.now && !closed ? colors.text : colors.textSecondary} faint={colors.textSecondary} />
              {closed ? <><View style={{ flex: 1 }} /><Icon name="lock" size={13} color={colors.textSecondary} /><Text variant="captionStrong" tone="secondary" numberOfLines={1} style={{ fontSize: 11 }}>{t('gameShop.needsLevel', { level: price.minLevel })}</Text></> : null}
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
