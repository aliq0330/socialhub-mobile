import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useTheme, withAlpha } from '@/core/theme';
import { useEconomyLabels } from '@/features/rewards';
import type { EconomyItem, StoreOffers } from '@/features/rewards/public';
import { Text } from '@/shared/components';

import { EndsIn, OffSeal, PriceTag } from './PriceTag';
import { RARITY_INK, SkinArt } from './SkinArt';
import { priceOf, valueOf } from './shelf';
import { Studio } from './Studio';

/** Words over the lower edge of a picture. */
export function Caption({ children }: { children: ReactNode }) {
  const corner = Math.max(0, useTheme().radius.xl - 2);
  return <LinearGradient pointerEvents="none" colors={[withAlpha('#000000', 0), withAlpha('#000000', 0.88)]} style={{ position: 'absolute', left: 2, right: 2, bottom: 2, borderBottomLeftRadius: corner, borderBottomRightRadius: corner, paddingHorizontal: 16, paddingTop: 44, paddingBottom: 13 }}>{children}</LinearGradient>;
}

/** The one thing that costs less today, the same for everybody, with the time it still stands. */
export function Deal({ item, offers, level, width, line, onPress, onOver }: { item: EconomyItem; /** In place of the line that explains the deal: the game it is from, on a page of all games. */ line?: string; offers: StoreOffers; level: number; width: number; onPress: () => void; onOver: () => void }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const labels = useEconomyLabels();
  const price = priceOf(item, offers);
  if (!price) return null;
  const name = labels.item(item.id);
  const locked = level < price.minLevel;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${t('gameShop.deal')}. ${name}. ${t('gameShop.nowLabel', { full: formatNumber(price.full), coins: formatNumber(price.now) })}`} onPress={onPress}>
      <Studio rarity={item.rarity} width={width} height={width * 0.7} radius={radius.xl} sheen>
        <SkinArt gameId={item.gameId} slot={item.slot} value={valueOf(item)} rarity={item.rarity} width={width - 4} />
      </Studio>
      <View style={{ position: 'absolute', left: 14, right: 14, top: 14, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ height: 26, borderRadius: 13, paddingHorizontal: 11, justifyContent: 'center', backgroundColor: colors.primary }}><Text variant="captionStrong" style={{ color: colors.onPrimary }}>{t('gameShop.deal')}</Text></View>
        <OffSeal full={price.full} now={price.now} />
        <View style={{ flex: 1 }} />
        <View style={{ height: 26, borderRadius: 13, paddingHorizontal: 10, justifyContent: 'center', backgroundColor: withAlpha('#000000', 0.6) }}><EndsIn endsAt={offers.endsAt} color={colors.onAccent} onOver={onOver} /></View>
      </View>
      <Caption>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="captionStrong" style={{ color: RARITY_INK[item.rarity][0] }}>{labels.rarity(item.rarity)}</Text>
            <Text variant="heading" numberOfLines={1} adjustsFontSizeToFit style={{ color: colors.onAccent }}>{name}</Text>
            <Text variant="caption" numberOfLines={2} style={{ color: withAlpha(colors.onAccent, 0.75) }}>{locked ? t('gameShop.needsLevelLong', { level: price.minLevel }) : (line ?? t('gameShop.dealLine'))}</Text>
          </View>
          <PriceTag price={price} size={22} color={colors.onAccent} faint={withAlpha(colors.onAccent, 0.65)} />
        </View>
      </Caption>
    </Pressable>
  );
}
