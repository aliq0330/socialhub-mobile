import { Stack, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useEconomyMe, useEconomyUser, useMyBag } from '@/features/rewards';
import { ListRow, NavBar, Screen, Segmented } from '@/shared/components';

import { useOffered } from '../hooks/offered';
import { BagList } from './BagList';
import { SHOPS } from './catalog';
import { Coins } from './Coins';
import { StoreFront } from './StoreFront';

const GAMES = Object.keys(SHOPS).map((id) => ({ id }));

/** One page for every game's store and for everything I own: Mağaza and Çantam are its two sides. */
function Hub({ first }: { first: 'shop' | 'bag' }) {
  const t = useT();
  const { colors } = useTheme();
  const { live } = useEconomyUser();
  const me = useEconomyMe();
  const bag = useMyBag();
  const offered = useOffered(GAMES);
  const games = useMemo(() => offered.map((g) => g.id), [offered]);
  const [side, setSide] = useState(first);
  return (
    <Screen safeTop gap={14} refreshing={me.isRefetching || bag.isRefetching} onRefresh={() => void Promise.all([me.refetch(), bag.refetch()])}>
      <Stack.Screen options={{ headerShown: false }} />
      <NavBar
        title={side === 'bag' ? t('gameShop.bag.title') : t('gameShop.hubTitle')}
        right={live && me.data ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('games.home.coinsLabel', { coins: formatNumber(me.data.wallet.balance) })} onPress={() => router.push(ROUTES.rewardsWallet)} style={{ height: 44, borderRadius: 22, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: colors.surface }}>
            <Coins value={me.data.wallet.balance} />
          </Pressable>
        ) : undefined}
      />
      <Segmented options={[{ value: 'shop', label: t('gameShop.tabs.shop') }, { value: 'bag', label: t('gameShop.bag.title') }]} value={side} onChange={setSide} accessibilityLabel={t('gameShop.hubTitle')} />
      {side === 'bag' ? <BagList games={games} onStore={() => setSide('shop')} /> : <StoreFront games={games} />}
    </Screen>
  );
}

export function ShopHubScreen() {
  return <Hub first="shop" />;
}

export function BagHubScreen() {
  return <Hub first="bag" />;
}

/** The row into the bag, on my profile and on the games page. */
export function BagRow() {
  const t = useT();
  const { colors } = useTheme();
  return <ListRow icon="bag-handle" iconColor={colors.accents[0]} title={t('gameShop.bag.title')} subtitle={t('gameShop.bag.line')} onPress={() => router.push(ROUTES.gameBag)} />;
}
