import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useEconomyLabels, useWorn } from '@/features/rewards';
import type { EconomyItem } from '@/features/rewards/public';
import { Button, EmptyState, SectionHeader, Text } from '@/shared/components';

import { affordable } from './bag';
import { useCounter } from './ItemSheet';
import { SkinArt } from './SkinArt';
import { countersOf, triedOn, valueOf } from './shelf';
import { ShopTile } from './ShopTile';
import { Studio } from './Studio';
import { WearShelf, wornHere } from './WearShelf';

/** My things of one game: what I wear now, then a shelf for every place something of mine fits. Before the first thing: what I could buy today. */
export function GameBag({ gameId, items, level, coins, onOpen, onTab }: { gameId: string; items: readonly EconomyItem[]; level: number; coins: number; onOpen: (id: string) => void; onTab: (tab: 'shop' | 'road') => void }) {
  const t = useT();
  const { colors, layout, radius } = useTheme();
  const labels = useEconomyLabels();
  const counter = useCounter();
  const worn = useWorn(gameId);
  const { width: page } = useWindowDimensions();
  const room = Math.min(page, 560) - layout.screenPadding * 2;
  const mine = useMemo(() => items.filter((i) => i.owned), [items]);
  const counters = useMemo(() => countersOf(gameId, mine), [gameId, mine]);
  const on = mine.filter((i) => (wornHere(i.slot) ? worn[i.slot] === valueOf(i) : i.equipped && triedOn(i.slot)));
  const left = items.length - mine.length;

  if (mine.length === 0) {
    const goods = affordable(items, level, coins);
    return (
      <>
        <EmptyState icon="gamepad" title={t('gameShop.bag.gameEmpty', { game: labels.scope(gameId) })} description={t('gameShop.bag.emptyLine')} actionLabel={t('gameShop.bag.toStore')} onAction={() => onTab('shop')} />
        {goods.length > 0 ? (
          <>
            <SectionHeader flush title={t('gameShop.bag.affordable')} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {goods.map((i) => <ShopTile key={i.id} item={i} level={level} coins={coins} width={Math.floor((room - 12) / 2)} onPress={onOpen} />)}
            </View>
          </>
        ) : null}
        <Button label={t('gameShop.tabs.road')} icon="gift" variant="secondary" onPress={() => onTab('road')} />
      </>
    );
  }
  const small = Math.floor((room - 24 - 20) / 3);
  const first = on.find((i) => triedOn(i.slot)) ?? mine.find((i) => triedOn(i.slot));
  return (
    <>
      <View style={{ borderRadius: radius.xl, backgroundColor: colors.surface, padding: 12, gap: 12 }}>
        <Text variant="heading" accessibilityRole="header">{t('gameShop.bag.worn')}</Text>
        {on.length === 0 ? <Text variant="body" tone="secondary">{t('gameShop.bag.nothingWorn')}</Text> : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {on.map((i) => (
              <Pressable key={i.id} accessibilityRole="button" accessibilityLabel={labels.item(i.id)} onPress={() => onOpen(i.id)} style={{ width: small, gap: 4 }}>
                <Studio rarity={i.rarity} width={small} height={small * 0.75} radius={14}><SkinArt gameId={gameId} slot={i.slot} value={valueOf(i)} rarity={i.rarity} width={small - 4} /></Studio>
                <Text variant="captionStrong" tone="secondary" numberOfLines={1} style={{ textAlign: 'center' }}>{counter(gameId, i.slot).title}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {first ? <Button label={t('gameShop.bag.see')} icon="play" variant="secondary" onPress={() => router.push(ROUTES.gameShopTry(gameId, first.id))} /> : null}
      </View>
      {counters.map((s) => <WearShelf key={s} gameId={gameId} slot={s} items={mine} width={room} onInfo={onOpen} />)}
      {left > 0 ? <Button label={t('gameShop.bag.more', { count: left })} icon="bag-handle-outline" variant="secondary" onPress={() => onTab('shop')} /> : null}
    </>
  );
}
