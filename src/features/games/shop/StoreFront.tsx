import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useEconomyLabels, useEconomyMe, useEconomyUser, useMyBag, useStoreOffers } from '@/features/rewards';
import { rewardDay } from '@/features/rewards/public';
import { Button, ListGroup, ListRow, SectionHeader, Text } from '@/shared/components';

import { GameCard } from '../components/Covers';
import { shelved } from '../engine/shelves';
import { bagView, forMe, playedGames } from './bag';
import { SHOPS } from './catalog';
import { Deal } from './Deal';
import { guestShelf } from './shelf';
import { ReadyMissions } from './ShopEntry';
import { ShopTile } from './ShopTile';
import { VICTORIES } from './victory';

const size = (id: string): number => SHOPS[id]!.slots.reduce((n, s) => n + Object.keys(s.items).length, 0) + Object.keys(VICTORIES[id] ?? {}).length;
const NO_GAMES: readonly { gameId: string; games: number }[] = [];
const NOTHING_OWNED = { items: [], totals: {} };

/** The store side of the page of all stores: the deal and a few goods of the games I play, my games, then every store on the shelves of the games page. */
export function StoreFront({ games }: { games: readonly string[] }) {
  const t = useT();
  const { layout } = useTheme();
  const { width } = useWindowDimensions();
  const labels = useEconomyLabels();
  const { live } = useEconomyUser();
  const me = useEconomyMe().data;
  const bag = useMyBag().data;
  const day = rewardDay(new Date());
  const played = useMemo(() => playedGames(me?.careers ?? NO_GAMES, games), [me, games]);
  const owned = useMemo(() => new Set((bag ?? NOTHING_OWNED).items.map((i) => i.id)), [bag]);
  const share = useMemo(() => new Map(bagView(bag ?? NOTHING_OWNED, games).games.map((g) => [g.gameId, g])), [bag, games]);
  const goods = useMemo(() => forMe(played, owned, day), [played, owned, day]);
  const top = played[0] ?? games[0] ?? '';
  const offers = useStoreOffers(top);
  const deal = useMemo(() => guestShelf(top).find((i) => i.id === offers.data?.deal?.item && !owned.has(i.id)) ?? null, [top, offers.data, owned]);
  const room = Math.min(width, 560) - layout.screenPadding * 2;
  const mine = (id: string) => {
    const g = share.get(id);
    const total = g?.total ?? bag?.totals[id];
    return bag && total ? t('gameShop.bag.share', { owned: formatNumber(g?.owned ?? 0), total: formatNumber(total) }) : t('gameShop.items', { count: size(id) });
  };
  return (
    <>
      <Text variant="body" tone="secondary">{t('gameShop.hubLine')}</Text>
      {live ? <ReadyMissions /> : null}
      {deal && offers.data ? <Deal item={deal} offers={offers.data} width={room} level={99} line={labels.scope(top)} onPress={() => router.push(ROUTES.gameShopItem(top, deal.id))} onOver={() => void offers.refetch()} /> : null}
      {goods.length > 0 ? (
        <>
          <SectionHeader flush title={t('gameShop.bag.forYou')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: layout.screenPadding }} style={{ marginHorizontal: -layout.screenPadding }}>
            {goods.map((i) => <ShopTile key={i.id} item={i} game={labels.scope(i.gameId)} level={99} coins={me?.wallet.balance ?? 0} width={156} onPress={(id) => router.push(ROUTES.gameShopItem(i.gameId, id))} />)}
          </ScrollView>
        </>
      ) : null}
      {played.length > 0 ? (
        <>
          <SectionHeader flush title={t('gameShop.bag.played')} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {played.slice(0, played.length > 3 ? 4 : 2).map((id) => (
              <View key={id} style={{ flexBasis: '45%', flexGrow: 1, maxWidth: '49%', flexDirection: 'row' }}>
                <GameCard gameId={id} title={labels.scope(id)} subtitle={mine(id)} onPress={() => router.push(ROUTES.gameShop(id))} />
              </View>
            ))}
          </View>
        </>
      ) : null}
      {shelved(games.map((id) => ({ id }))).map(({ shelf, games: row }) => (
        <View key={shelf} style={{ gap: 8 }}>
          <SectionHeader flush title={t(`games.shelves.${shelf}`)} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {row.map(({ id }) => <View key={id} style={{ width: Math.floor((room - 20) / 3), flexDirection: 'row' }}><GameCard size="small" gameId={id} title={labels.scope(id)} subtitle={mine(id)} onPress={() => router.push(ROUTES.gameShop(id))} /></View>)}
          </View>
        </View>
      ))}
      <ListGroup>
        <ListRow icon="sparkles" title={t('gameShop.frames')} subtitle={t('gameShop.framesLine')} onPress={() => router.push(ROUTES.rewardsItems('global'))} />
      </ListGroup>
      {live ? null : <Button label={t('gameShop.signInButton')} icon="login" onPress={() => router.push(ROUTES.login)} />}
    </>
  );
}
