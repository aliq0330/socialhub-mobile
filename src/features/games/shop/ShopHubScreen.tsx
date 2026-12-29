import { Stack, router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useEconomyLabels, useEconomyMe, useEconomyUser } from '@/features/rewards';
import { Button, ListGroup, ListRow, NavBar, Screen, Text } from '@/shared/components';

import { useOffered } from '../hooks/offered';
import { GameCard } from '../components/Covers';
import { SHOPS } from './catalog';
import { VICTORIES } from './victory';
import { ReadyMissions } from './ShopEntry';
import { Coins } from './Coins';

const GAMES = Object.keys(SHOPS).map((id) => ({ id }));
const size = (id: string): number => SHOPS[id]!.slots.reduce((n, s) => n + Object.keys(s.items).length, 0) + Object.keys(VICTORIES[id] ?? {}).length;

/** The way into every game's store: my coins, the missions waiting to be taken, the profile frames, then one bright card per game. */
export function ShopHubScreen() {
  const t = useT();
  const { colors } = useTheme();
  const labels = useEconomyLabels();
  const { live } = useEconomyUser();
  const me = useEconomyMe();
  const games = useOffered(GAMES);
  return (
    <Screen safeTop gap={14} refreshing={me.isRefetching} onRefresh={() => void me.refetch()}>
      <Stack.Screen options={{ headerShown: false }} />
      <NavBar
        title={t('gameShop.hubTitle')}
        right={live && me.data ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('games.home.coinsLabel', { coins: formatNumber(me.data.wallet.balance) })} onPress={() => router.push(ROUTES.rewardsWallet)} style={{ height: 44, borderRadius: 22, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: colors.surface }}>
            <Coins value={me.data.wallet.balance} />
          </Pressable>
        ) : undefined}
      />
      <Text variant="body" tone="secondary">{t('gameShop.hubLine')}</Text>
      {live ? <ReadyMissions /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {games.map(({ id }) => (
          <View key={id} style={{ flexBasis: '45%', flexGrow: 1, maxWidth: '49%', flexDirection: 'row' }}>
            <GameCard gameId={id} title={labels.scope(id)} subtitle={t('gameShop.items', { count: size(id) })} onPress={() => router.push(ROUTES.gameShop(id))} />
          </View>
        ))}
      </View>
      <ListGroup>
        <ListRow icon="sparkles" title={t('gameShop.frames')} subtitle={t('gameShop.framesLine')} onPress={() => router.push(ROUTES.rewardsItems('global'))} />
      </ListGroup>
      {live ? null : <Button label={t('gameShop.signInButton')} icon="login" onPress={() => router.push(ROUTES.login)} />}
    </Screen>
  );
}
