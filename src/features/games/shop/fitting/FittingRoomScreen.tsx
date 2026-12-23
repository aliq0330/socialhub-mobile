import { Stack, router } from 'expo-router';
import { Children, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { GameLookProvider, useTheme } from '@/core/theme';
import { TryOn, useEconomyLabels, useEconomyMe, useEconomyUser, useRuleText, useScopeItems } from '@/features/rewards';
import { bestRule, type EconomyItem } from '@/features/rewards/public';
import { Button, Chip, EmptyState, IconButton, LoadingState, Notice, Screen, Text } from '@/shared/components';

import { gameLook } from '../../games/looks';
import { SHOPS } from '../catalog';
import { useCounter } from '../ItemSheet';
import { PriceTag } from '../PriceTag';
import { Reveal } from '../Reveal';
import { SkinArt } from '../SkinArt';
import { byRarity, countersOf, guestShelf, triedOn, valueOf } from '../shelf';
import { Studio } from '../Studio';
import { useShopAction } from '../useShopAction';
import { FittingStage } from './stages';

/** Where another counter needs another picture (the winners' steps, the crosshair) the stage changes with it. */
const viewOf = (gameId: string, slot: string): string => (slot === 'victory' ? 'victory' : gameId === 'nightfall' ? slot : 'game');

/**
 * The fitting room of a store: the game itself with the things on the shelf put on before buying them. Several counters can be combined; what
 * is tried on is only seen here (`TryOn`), and nothing in here counts as a match.
 */
export function FittingRoomScreen({ gameId, itemId }: { gameId: string; itemId?: string }) {
  useNoSwipeBack();
  return (
    <GameLookProvider look={gameLook(gameId)}>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <Room gameId={gameId} first={itemId ?? null} />
    </GameLookProvider>
  );
}

function Room({ gameId, first }: { gameId: string; first: string | null }) {
  const t = useT();
  const { live } = useEconomyUser();
  const me = useEconomyMe();
  const q = useScopeItems(gameId);
  const guest = useMemo(() => guestShelf(gameId), [gameId]);
  const all = live ? (q.data?.items ?? []) : guest;
  const goods = useMemo(() => all.filter((i) => triedOn(i.slot)), [all]);
  const leave = () => (router.canGoBack() ? router.back() : router.replace(ROUTES.gameShop(gameId)));
  if (!SHOPS[gameId]) return <Screen><EmptyState icon="gamepad" title={t('games.detail.notFound')} actionLabel={t('gameShop.hubTitle')} onAction={() => router.replace(ROUTES.gameShops)} /></Screen>;
  if (goods.length === 0) return <Screen>{live && q.isPending ? <LoadingState layout="list" count={3} /> : <EmptyState icon="gamepad" title={t('gameShop.tryFailed')} actionLabel={t('gameShop.title')} onAction={leave} />}</Screen>;
  return <Fitting gameId={gameId} goods={goods} first={goods.find((i) => i.id === first) ?? goods[0]!} level={live ? (q.data?.level ?? 1) : 99} coins={live ? (q.data?.coins ?? me.data?.wallet.balance ?? 0) : 0} onLeave={leave} />;
}

function Fitting({ gameId, goods, first, level, coins, onLeave }: { gameId: string; goods: readonly EconomyItem[]; first: EconomyItem; level: number; coins: number; onLeave: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const wide = width > height;
  const counter = useCounter();
  const [chosen, setChosen] = useState(first.id);
  const [look, setLook] = useState<Record<string, string>>(() => ({ [first.slot]: valueOf(first) }));
  const item = goods.find((i) => i.id === chosen) ?? first;
  const counters = useMemo(() => countersOf(gameId, goods), [gameId, goods]);
  const shelf = useMemo(() => goods.filter((i) => i.slot === item.slot).sort(byRarity), [goods, item.slot]);
  const take = (i: EconomyItem) => { setChosen(i.id); setLook((l) => (l[i.slot] === valueOf(i) ? l : { ...l, [i.slot]: valueOf(i) })); };
  const own = insets.top;
  return (
    <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column', backgroundColor: colors.background }}>
      <View style={{ flex: 1, overflow: 'hidden' }}>
        <SafeAreaInsetsContext.Provider value={{ ...insets, bottom: wide ? insets.bottom : 0, right: wide ? 0 : insets.right }}>
          <TryOn gameId={gameId} look={look} slot={item.slot}>
            <FittingStage gameId={gameId} slot={viewOf(gameId, item.slot)} onLeave={onLeave} />
          </TryOn>
        </SafeAreaInsetsContext.Provider>
        {!hasOwnClose(gameId, item.slot) ? <View style={{ position: 'absolute', left: 12 + insets.left, top: own + 8 }}><IconButton icon="close" variant="onPhoto" label={t('common.shared.close')} onPress={onLeave} /></View> : null}
      </View>
      <View style={{ width: wide ? 320 : undefined, justifyContent: 'center', gap: 10, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 12), backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: wide ? 0 : 24, borderBottomLeftRadius: wide ? 24 : 0, borderTopWidth: 1, borderLeftWidth: wide ? 1 : 0, borderColor: colors.edge }}>
        <Strip at={counters.indexOf(item.slot)}>
          {counters.map((s) => (
            <Chip key={s} label={counter(gameId, s).title} selected={s === item.slot} onPress={() => { const next = goods.find((i) => i.slot === s && valueOf(i) === look[s]) ?? goods.filter((i) => i.slot === s).sort(byRarity)[0]; if (next) take(next); }} />
          ))}
        </Strip>
        <Strip key={item.slot} at={shelf.indexOf(item)}>
          {shelf.map((i) => <Swatch key={i.id} item={i} on={i.id === item.id} onPress={() => take(i)} />)}
        </Strip>
        <Buy key={item.id} item={item} level={level} coins={coins} width={wide ? 320 : Math.min(width, 480)} onLeave={onLeave} />
      </View>
    </View>
  );
}

/** A row that runs sideways and brings the chosen one (`at`) into view. */
function Strip({ at, children }: { at: number; children: ReactNode }) {
  const box = useRef<ScrollViewInstance | null>(null);
  const places = useRef(new Map<number, number>());
  const show = (animated: boolean) => { const x = places.current.get(at); if (x !== undefined) box.current?.scrollTo({ x: Math.max(0, x - 110), animated }); };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- when another one is chosen
  useEffect(() => show(true), [at]);
  return (
    <ScrollView ref={box} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 14 }} onContentSizeChange={() => show(false)}>
      {Children.map(children, (child, i) => <View onLayout={(e) => { places.current.set(i, e.nativeEvent.layout.x); if (i === at) show(false); }}>{child}</View>)}
    </ScrollView>
  );
}

/** Views of a whole match draw their own way out; pictures and stands do not. */
const hasOwnClose = (gameId: string, slot: string): boolean => slot !== 'victory' && !['racing', 'subway', 'okey', 'nightfall'].includes(gameId);

function Swatch({ item, on, onPress }: { item: EconomyItem; on: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const labels = useEconomyLabels();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={labels.item(item.id)} accessibilityState={{ selected: on }} onPress={onPress} style={{ borderRadius: 16, borderWidth: 3, borderColor: on ? colors.primary : 'transparent' }}>
      <Studio rarity={item.rarity} width={84} height={63} radius={13}><SkinArt gameId={item.gameId} slot={item.slot} value={valueOf(item)} rarity={item.rarity} width={81} /></Studio>
    </Pressable>
  );
}

function Buy({ item, level, coins, width, onLeave }: { item: EconomyItem; level: number; coins: number; width: number; onLeave: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  const labels = useEconomyLabels();
  const ruleText = useRuleText();
  const shop = useShopAction(item, level, coins, () => {});
  const { price, action, note } = shop;
  const rule = bestRule(item);
  const name = labels.item(item.id);
  const line = item.equipped ? t('gameShop.wearing') : item.owned ? t('gameShop.owned') : price && level < price.minLevel ? t('gameShop.needsLevelLong', { level: price.minLevel }) : rule && rule.kind !== 'coin' ? ruleText(rule, labels.scope(item.gameId)) : labels.rarity(item.rarity);
  if (shop.bought) {
    return (
      <View style={{ paddingHorizontal: 14, overflow: 'hidden' }}>
        <Reveal items={[item]} width={width - 28} title={t('gameShop.bought', { item: name })} busy={shop.busy} onWear={shop.canWear ? () => void shop.wear().then(shop.settle) : undefined} onClose={shop.settle} />
      </View>
    );
  }
  return (
    <View style={{ paddingHorizontal: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="heading" numberOfLines={1}>{name}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={2}>{line}</Text>
        </View>
        {price ? <PriceTag price={price} size={19} color={colors.text} faint={colors.textSecondary} /> : null}
      </View>
      {note ? <Notice tone={note.tone} message={note.message} /> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label={t('gameShop.tryBack')} variant="secondary" flex={!action} onPress={onLeave} />
        {action ? <Button label={action.label} icon={action.icon} variant={action.quiet ? 'secondary' : undefined} flex disabled={action.disabled} loading={action.loading} onPress={action.run} /> : null}
      </View>
    </View>
  );
}
