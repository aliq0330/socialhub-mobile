import { LinearGradient } from 'expo-linear-gradient';
import { Stack, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { GameLookProvider, displayText, useTheme, withAlpha } from '@/core/theme';
import { MissionList, useEconomyLabels, useEconomyMe, useEconomyUser, useSyncWorn } from '@/features/rewards';
import { coinRule, rewardDay, type EconomyItem } from '@/features/rewards/public';
import { Button, Card, Chip, EmptyState, ErrorState, Icon, LoadingState, LookArt, NavBar, ProgressBar, Screen, SectionHeader, Segmented, Text } from '@/shared/components';

import { GameThumb } from '../components/Covers';
import { gameLook } from '../games/looks';
import { SHOPS } from './catalog';
import { ItemSheet, useCounter } from './ItemSheet';
import { RewardRoad } from './RewardRoad';
import { SkinArt, tileGround } from './SkinArt';
import { byRarity, countersOf, featuredOf, guestShelf, setOf, valueOf } from './shelf';
import { Coins, ShopTile, useItemState } from './ShopTile';

type Tab = 'shop' | 'missions' | 'road';

/**
 * The store of one game, in the game's own look (docs/GAME-STORE.md): today's showcase, its set, one counter per slot, its missions and
 * the road of level and achievement prizes. Everything is the server's state; a guest sees the same shelf and is asked to sign in.
 */
export function GameShopScreen({ gameId, tab }: { gameId: string; tab?: string }) {
  return (
    <GameLookProvider look={gameLook(gameId)}>
      <Stack.Screen options={{ headerShown: false }} />
      <Shop gameId={gameId} first={tab === 'missions' || tab === 'road' ? tab : 'shop'} />
    </GameLookProvider>
  );
}

function Shop({ gameId, first }: { gameId: string; first: Tab }) {
  const t = useT();
  const { colors } = useTheme();
  const { live } = useEconomyUser();
  const me = useEconomyMe();
  const q = useSyncWorn(gameId);
  const [tab, setTab] = useState<Tab>(first);
  const [openId, setOpenId] = useState<string | null>(null);
  const shop = SHOPS[gameId];
  const items = useMemo(() => (live ? (q.data?.items ?? []) : guestShelf(gameId)), [live, q.data, gameId]);
  const level = live ? (q.data?.level ?? 1) : 99;
  const coins = live ? (q.data?.coins ?? me.data?.wallet.balance ?? 0) : 0;
  const pays = gameId !== 'okey' && gameId !== 'nightfall';
  const open = items.find((i) => i.id === openId) ?? null;
  const pill = live ? (
    <Pressable accessibilityRole="button" accessibilityLabel={t('games.home.coinsLabel', { coins: formatNumber(coins) })} onPress={() => router.push(ROUTES.rewardsWallet)} style={{ height: 44, borderRadius: 22, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: colors.surface }}>
      <Coins value={coins} />
    </Pressable>
  ) : null;

  if (!shop) return <Screen safeTop><NavBar title={t('gameShop.title')} /><EmptyState icon="gamepad" title={t('games.detail.notFound')} /></Screen>;
  return (
    <Screen safeTop gap={14} refreshing={q.isRefetching} onRefresh={() => void Promise.all([q.refetch(), me.refetch()])}>
      <NavBar title={t('gameShop.title')} right={pill} />
      <Hero gameId={gameId} items={items} />
      <Segmented options={(['shop', 'missions', 'road'] as const).map((v) => ({ value: v, label: t(`gameShop.tabs.${v}`) }))} value={tab} onChange={setTab} accessibilityLabel={t('gameShop.title')} />
      {live && q.isPending ? <LoadingState layout="list" count={4} /> : null}
      {live && q.isError ? <ErrorState message={q.error.message} onRetry={() => void q.refetch()} /> : null}
      {items.length > 0 && tab === 'shop' ? <Shelves gameId={gameId} items={items} level={level} coins={coins} onOpen={setOpenId} /> : null}
      {tab !== 'shop' && !pays ? <EmptyState icon="flag" title={t('gameShop.noMissions')} description={t('gameShop.noMissionsLine')} /> : null}
      {tab !== 'shop' && pays && !live ? <EmptyState icon="login" title={t('rewards.economy.signInTitle')} description={t('rewards.economy.signInHint')} /> : null}
      {tab === 'missions' && pays && live ? <MissionList scope={gameId} /> : null}
      {tab === 'road' && pays && live ? <RewardRoad gameId={gameId} items={items} level={level} onOpen={setOpenId} /> : null}
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
        <Icon name="coin" size={24} color={colors.primaryInk} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text variant="bodyStrong">{t('gameShop.howTitle')}</Text>
          <Text variant="caption" tone="secondary">{pays ? t('gameShop.howLine') : t('gameShop.noCoinsHere')}</Text>
        </View>
      </Card>
      <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{t('gameShop.onlyLooks')}</Text>
      <ItemSheet item={open} level={level} coins={coins} onClose={() => setOpenId(null)} />
      <Button label={t('gameShop.hubTitle')} variant="ghost" compact onPress={() => router.push(ROUTES.gameShops)} />
    </Screen>
  );
}

/** The game's sign with its large picture and how much of the store is mine. */
function Hero({ gameId, items }: { gameId: string; items: readonly EconomyItem[] }) {
  const t = useT();
  const theme = useTheme();
  const { colors, radius } = theme;
  const labels = useEconomyLabels();
  const owned = items.filter((i) => i.owned).length;
  return (
    <View style={{ borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.lobby, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <LookArt quiet />
      <GameThumb gameId={gameId} size={86} />
      <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
        <Text variant="title" accessibilityRole="header" numberOfLines={2} adjustsFontSizeToFit style={{ ...displayText(theme), color: colors.onLobby }}>{labels.scope(gameId)}</Text>
        <Text variant="captionStrong" style={{ color: colors.onLobbyDim }}>{t('gameShop.ownedOf', { owned: formatNumber(owned), total: formatNumber(items.length) })}</Text>
        <ProgressBar value={items.length ? owned / items.length : 0} height={9} />
      </View>
    </View>
  );
}

function Shelves({ gameId, items, level, coins, onOpen }: { gameId: string; items: readonly EconomyItem[]; level: number; coins: number; onOpen: (id: string) => void }) {
  const t = useT();
  const { colors, layout } = useTheme();
  const { width: page } = useWindowDimensions();
  const counter = useCounter();
  const counters = useMemo(() => countersOf(gameId, items), [gameId, items]);
  const own = SHOPS[gameId]!.slots[0]!.slot;
  const [slot, setSlot] = useState(own);
  const shown = counters.includes(slot) ? slot : counters[0]!;
  const goods = useMemo(() => items.filter((i) => i.slot === shown).sort(byRarity), [items, shown]);
  const today = useMemo(() => featuredOf(items, rewardDay(new Date())), [items]);
  const set = useMemo(() => setOf(gameId, items), [gameId, items]);
  const room = Math.min(page, 560) - layout.screenPadding * 2;
  const tile = Math.floor((room - 10) / 2);
  const c = counter(gameId, shown);
  return (
    <>
      <SectionHeader flush title={t('gameShop.featured')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={room * 0.78 + 10} decelerationRate="fast" contentContainerStyle={{ gap: 10, paddingHorizontal: layout.screenPadding }} style={{ marginHorizontal: -layout.screenPadding }}>
        {today.map((i) => <Showpiece key={i.id} item={i} level={level} width={room * 0.78} onPress={() => onOpen(i.id)} />)}
      </ScrollView>
      {set ? (
        <Card style={{ gap: 10, padding: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Text variant="bodyStrong">{t('gameShop.set')}</Text>
            <Text variant="captionStrong" tone="secondary">{t('gameShop.setProgress', { owned: set.owned, total: 3 })}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {[...set.pieces, ...(set.prize ? [set.prize] : [])].map((p, i) => {
              const w = Math.floor((room - 24 - 18 - 20) / 4);
              return (
                <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {i === 3 ? <Icon name="arrow-right" size={14} tone="secondary" /> : null}
                  <Pressable accessibilityRole="button" accessibilityLabel={counter(gameId, p.slot).title} onPress={() => onOpen(p.id)}>
                    <LinearGradient colors={tileGround(p.rarity)} style={{ width: w, height: w, borderRadius: 14, overflow: 'hidden', justifyContent: 'center', opacity: p.owned ? 1 : 0.75, borderWidth: p.owned ? 2 : 0, borderColor: colors.primary }}>
                      <SkinArt gameId={gameId} slot={p.slot} value={valueOf(p)} rarity={p.rarity} width={w} />
                      {p.owned ? <View style={{ position: 'absolute', right: 3, top: 3, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={13} color={colors.onPrimary} /></View> : null}
                    </LinearGradient>
                  </Pressable>
                </View>
              );
            })}
          </View>
          <Text variant="caption" tone="secondary">{set.prize?.slot === 'badge' ? t('gameShop.setHint') : t('gameShop.setHintLook')}</Text>
        </Card>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: layout.screenPadding }} style={{ marginHorizontal: -layout.screenPadding }}>
        {counters.map((s) => <Chip key={s} label={counter(gameId, s).title} selected={s === shown} onPress={() => setSlot(s)} />)}
      </ScrollView>
      <View style={{ gap: 2 }}>
        <SectionHeader flush title={c.title} />
        {c.hint ? <Text variant="caption" tone="secondary">{c.hint}</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {goods.map((i) => <ShopTile key={i.id} item={i} level={level} coins={coins} width={tile} onPress={onOpen} />)}
      </View>
    </>
  );
}

/** A large card of today's showcase. */
function Showpiece({ item, level, width, onPress }: { item: EconomyItem; level: number; width: number; onPress: () => void }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const labels = useEconomyLabels();
  const state = useItemState()(item, level);
  const coin = item.listed && !item.owned ? coinRule(item) : null;
  const name = labels.item(item.id);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('gameShop.cardLabel', { name, rarity: labels.rarity(item.rarity), state })} onPress={onPress}>
      <LinearGradient colors={tileGround(item.rarity)} style={{ width, height: width * 0.75, borderRadius: radius.xl, overflow: 'hidden' }}>
        <SkinArt gameId={item.gameId} slot={item.slot} value={valueOf(item)} rarity={item.rarity} width={width} />
        <LinearGradient colors={[withAlpha('#000000', 0), withAlpha('#000000', 0.86)]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14, paddingTop: 40, paddingBottom: 12, flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="captionStrong" style={{ color: colors.onAccent }}>{labels.rarity(item.rarity)}</Text>
            <Text variant="heading" numberOfLines={1} adjustsFontSizeToFit style={{ color: colors.onAccent }}>{name}</Text>
          </View>
          {coin && level >= coin.minLevel ? <Coins value={coin.price} size={20} color={colors.onAccent} /> : <Text variant="captionStrong" style={{ color: colors.onAccent }}>{state}</Text>}
        </LinearGradient>
      </LinearGradient>
    </Pressable>
  );
}
