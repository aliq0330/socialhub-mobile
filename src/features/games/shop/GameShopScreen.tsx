import { LinearGradient } from 'expo-linear-gradient';
import { Stack, router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { GameLookProvider, displayText, useTheme, withAlpha } from '@/core/theme';
import { MissionList, useEconomyLabels, useEconomyMe, useEconomyUser, usePurchaseSet, useStoreOffers, useSyncWorn, useWear } from '@/features/rewards';
import { rewardDay, type EconomyItem, type StoreOffers } from '@/features/rewards/public';
import { Button, Card, Chip, EmptyState, ErrorState, Icon, LoadingState, LookArt, NavBar, Notice, ProgressBar, Screen, SectionHeader, Segmented, Sheet, Text } from '@/shared/components';

import { GameThumb } from '../components/Covers';
import { gameLook } from '../games/looks';
import { SHOPS } from './catalog';
import { ItemSheet, useCounter } from './ItemSheet';
import { Coins } from './Coins';
import { EndsIn, OffSeal, PriceTag } from './PriceTag';
import { Reveal } from './Reveal';
import { RewardRoad } from './RewardRoad';
import { RARITY_INK, SkinArt } from './SkinArt';
import { byRarity, countersOf, featuredOf, guestShelf, priceOf, setOf, triedOn, valueOf } from './shelf';
import { ShopTile, useItemState } from './ShopTile';
import { Studio } from './Studio';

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

/** The game's sign and how much of the store is mine. */
function Hero({ gameId, items }: { gameId: string; items: readonly EconomyItem[] }) {
  const t = useT();
  const theme = useTheme();
  const { colors, radius } = theme;
  const labels = useEconomyLabels();
  const owned = items.filter((i) => i.owned).length;
  return (
    <View style={{ borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.lobby, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <LookArt quiet />
      <GameThumb gameId={gameId} size={72} />
      <View style={{ flex: 1, minWidth: 0, gap: 7 }}>
        <Text variant="title" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={{ ...displayText(theme), color: colors.onLobby }}>{labels.scope(gameId)}</Text>
        <Text variant="captionStrong" style={{ color: colors.onLobbyDim }}>{t('gameShop.ownedOf', { owned: formatNumber(owned), total: formatNumber(items.length) })}</Text>
        <ProgressBar value={items.length ? owned / items.length : 0} height={8} />
      </View>
    </View>
  );
}

function Shelves({ gameId, items, level, coins, onOpen }: { gameId: string; items: readonly EconomyItem[]; level: number; coins: number; onOpen: (id: string) => void }) {
  const t = useT();
  const { layout } = useTheme();
  const { width: page } = useWindowDimensions();
  const counter = useCounter();
  const offers = useStoreOffers(gameId);
  const counters = useMemo(() => countersOf(gameId, items), [gameId, items]);
  const own = SHOPS[gameId]!.slots[0]!.slot;
  const [slot, setSlot] = useState(own);
  const shown = counters.includes(slot) ? slot : counters[0]!;
  const goods = useMemo(() => items.filter((i) => i.slot === shown).sort(byRarity), [items, shown]);
  const deal = items.find((i) => i.id === offers.data?.deal?.item && !i.owned) ?? null;
  const today = useMemo(() => featuredOf(items, rewardDay(new Date())).filter((i) => i.id !== deal?.id), [items, deal]);
  const room = Math.min(page, 560) - layout.screenPadding * 2;
  const tile = Math.floor((room - 12) / 2);
  const c = counter(gameId, shown);
  return (
    <>
      {deal && offers.data ? <Deal item={deal} offers={offers.data} width={room} level={level} onPress={() => onOpen(deal.id)} onOver={() => void offers.refetch()} /> : null}
      <SectionHeader flush title={t('gameShop.featured')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={room * 0.86 + 12} decelerationRate="fast" contentContainerStyle={{ gap: 12, paddingHorizontal: layout.screenPadding }} style={{ marginHorizontal: -layout.screenPadding }}>
        {today.map((i, n) => <Showpiece key={i.id} item={i} level={level} offers={offers.data} width={room * 0.86} sheen={n === 0} onPress={() => onOpen(i.id)} />)}
      </ScrollView>
      <SetCard gameId={gameId} items={items} offers={offers.data ?? null} level={level} coins={coins} room={room} onOpen={onOpen} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: layout.screenPadding }} style={{ marginHorizontal: -layout.screenPadding }}>
        {counters.map((s) => <Chip key={s} label={counter(gameId, s).title} selected={s === shown} onPress={() => setSlot(s)} />)}
      </ScrollView>
      <View style={{ gap: 2 }}>
        <SectionHeader flush title={c.title} />
        {c.hint ? <Text variant="caption" tone="secondary">{c.hint}</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {goods.map((i) => <ShopTile key={i.id} item={i} level={level} coins={coins} offers={offers.data} width={tile} onPress={onOpen} />)}
      </View>
    </>
  );
}

/** Words over the lower edge of a picture. */
function Caption({ children }: { children: ReactNode }) {
  const corner = Math.max(0, useTheme().radius.xl - 2);
  return <LinearGradient pointerEvents="none" colors={[withAlpha('#000000', 0), withAlpha('#000000', 0.88)]} style={{ position: 'absolute', left: 2, right: 2, bottom: 2, borderBottomLeftRadius: corner, borderBottomRightRadius: corner, paddingHorizontal: 16, paddingTop: 44, paddingBottom: 13 }}>{children}</LinearGradient>;
}

/** The one thing that costs less today, the same for everybody, with the time it still stands. */
function Deal({ item, offers, level, width, onPress, onOver }: { item: EconomyItem; offers: StoreOffers; level: number; width: number; onPress: () => void; onOver: () => void }) {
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
            <Text variant="caption" numberOfLines={1} style={{ color: withAlpha(colors.onAccent, 0.75) }}>{locked ? t('gameShop.needsLevelLong', { level: price.minLevel }) : t('gameShop.dealLine')}</Text>
          </View>
          <PriceTag price={price} size={22} color={colors.onAccent} faint={withAlpha(colors.onAccent, 0.65)} />
        </View>
      </Caption>
    </Pressable>
  );
}

/** A large card of today's showcase. */
function Showpiece({ item, level, offers, width, sheen, onPress }: { item: EconomyItem; level: number; offers?: StoreOffers; width: number; sheen: boolean; onPress: () => void }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const labels = useEconomyLabels();
  const state = useItemState()(item, level);
  const price = priceOf(item, offers);
  const name = labels.item(item.id);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('gameShop.cardLabel', { name, rarity: labels.rarity(item.rarity), state })} onPress={onPress}>
      <Studio rarity={item.rarity} width={width} height={width * 0.75} radius={radius.xl} sheen={sheen}>
        <SkinArt gameId={item.gameId} slot={item.slot} value={valueOf(item)} rarity={item.rarity} width={width - 4} />
      </Studio>
      <Caption>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="captionStrong" style={{ color: RARITY_INK[item.rarity][0] }}>{labels.rarity(item.rarity)}</Text>
            <Text variant="heading" numberOfLines={1} adjustsFontSizeToFit style={{ color: colors.onAccent }}>{name}</Text>
          </View>
          {price && level >= price.minLevel ? <PriceTag price={price} size={20} color={colors.onAccent} faint={withAlpha(colors.onAccent, 0.65)} /> : <Text variant="captionStrong" style={{ color: colors.onAccent }}>{state}</Text>}
        </View>
      </Caption>
    </Pressable>
  );
}

/** The three pieces of the set, what the third one brings, and all missing ones in one purchase. */
function SetCard({ gameId, items, offers, level, coins, room, onOpen }: { gameId: string; items: readonly EconomyItem[]; offers: StoreOffers | null; level: number; coins: number; room: number; onOpen: (id: string) => void }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const counter = useCounter();
  const labels = useEconomyLabels();
  const set = useMemo(() => setOf(gameId, items), [gameId, items]);
  const buy = usePurchaseSet();
  const { wear, busy } = useWear(gameId);
  const [note, setNote] = useState<string | null>(null);
  const [bought, setBought] = useState<EconomyItem[] | null>(null);
  if (!set) return null;
  const offer = offers?.set ?? null;
  const w = Math.floor((room - 24 - 16) / 3);
  const get = async () => {
    if (!offer) return;
    setNote(null);
    const pieces = items.filter((i) => offer.items.includes(i.id));
    try {
      await buy.mutateAsync({ scope: gameId, expected: offer.price });
      setBought(pieces);
    } catch (e) {
      setNote(e instanceof Error ? e.message : t('common.shared.somethingWentWrongPleaseTry'));
    }
  };
  const wearAll = async () => {
    for (const p of bought ?? []) if (triedOn(p.slot)) await wear(p.slot, valueOf(p));
    setBought(null);
  };
  const short = offer ? offer.price - coins : 0;
  return (
    <>
      <LinearGradient colors={[colors.surface, colors.lobby]} style={{ borderRadius: radius.xl, borderWidth: 1, borderColor: withAlpha(RARITY_INK.legendary[0], 0.45), padding: 12, gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <Text variant="heading" numberOfLines={1} style={{ flex: 1 }}>{t('gameShop.set')}</Text>
          {offer ? <OffSeal full={offer.full} now={offer.price} /> : null}
          <Text variant="captionStrong" tone="secondary">{t('gameShop.setProgress', { owned: set.owned, total: 3 })}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {set.pieces.map((p) => (
            <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={labels.item(p.id)} onPress={() => onOpen(p.id)} style={{ width: w, gap: 5 }}>
              <Studio rarity={p.rarity} width={w} height={w * 0.75} radius={15}><SkinArt gameId={gameId} slot={p.slot} value={valueOf(p)} rarity={p.rarity} width={w - 4} /></Studio>
              {p.owned ? <View style={{ position: 'absolute', right: 5, top: 5, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={14} color={colors.onPrimary} /></View> : null}
              <Text variant="captionStrong" tone="secondary" numberOfLines={1} style={{ textAlign: 'center' }}>{counter(gameId, p.slot).title}</Text>
            </Pressable>
          ))}
        </View>
        {set.prize ? (
          <Pressable accessibilityRole="button" accessibilityLabel={labels.item(set.prize.id)} onPress={() => onOpen(set.prize!.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Studio rarity={set.prize.rarity} width={64} height={52} radius={12}><SkinArt gameId={gameId} slot={set.prize.slot} value={valueOf(set.prize)} rarity={set.prize.rarity} width={60} /></Studio>
            <Text variant="caption" tone="secondary" style={{ flex: 1 }}>{set.prize.slot === 'badge' ? t('gameShop.setHint') : t('gameShop.setHintLook')}</Text>
          </Pressable>
        ) : null}
        {note ? <Notice tone="error" message={note} /> : null}
        {offer ? (
          <View style={{ gap: 6 }}>
            {level < offer.minLevel ? <Button label={t('gameShop.needsLevel', { level: offer.minLevel })} icon="lock" disabled />
              : short > 0 ? <Button label={t('gameShop.missing', { coins: formatNumber(short) })} icon="lock" disabled />
                : <Button label={t('gameShop.setBuy', { coins: formatNumber(offer.price) })} icon="coin" loading={buy.isPending} onPress={() => void get()} />}
            <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{t('gameShop.setSave', { coins: formatNumber(offer.full - offer.price) })}</Text>
          </View>
        ) : null}
      </LinearGradient>
      <Sheet visible={bought !== null} title={t('gameShop.set')} onClose={() => setBought(null)}>
        {bought ? <View style={{ paddingBottom: 16 }}><Reveal items={bought} width={Math.min(room, 420)} title={t('gameShop.setBought')} busy={busy} onWear={() => void wearAll()} onClose={() => setBought(null)} /></View> : null}
      </Sheet>
    </>
  );
}
