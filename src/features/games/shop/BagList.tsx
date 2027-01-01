import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';

import { ART } from '@/core/art';
import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useCurrentUserId, useMyProfile } from '@/features/account/public';
import { useEconomyLabels, useEconomyUser, useMyBag } from '@/features/rewards';
import type { BagItem } from '@/features/rewards/public';
import { Avatar, Badge, Card, Chip, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, ProgressBar, SectionHeader, Text } from '@/shared/components';

import { GameThumb } from '../components/Covers';
import { SHELF_IDS, shelfOf, type Shelf } from '../engine/shelves';
import { bagView, isFresh, profileSlotOf, type BagGame } from './bag';
import { BagItemArt } from './BagItemArt';

/** Çantam: everything I own over all games. What came last, what is seen on my profile, then one row per game that leads into that game's bag. */
export function BagList({ games, onStore }: { /** Games with a store that are open now. */ games: readonly string[]; onStore: () => void }) {
  const t = useT();
  const { colors, layout, radius } = useTheme();
  const labels = useEconomyLabels();
  const { live } = useEconomyUser();
  const userId = useCurrentUserId();
  const me = useMyProfile().data;
  const q = useMyBag();
  const [shelf, setShelf] = useState<Shelf | null>(null);
  const [now] = useState(() => Date.now());
  const view = useMemo(() => (q.data ? bagView(q.data, games) : null), [q.data, games]);

  if (!live) return <EmptyState icon="login" title={t('rewards.economy.signInTitle')} description={t('rewards.economy.signInHint')} actionLabel={t('gameShop.signInButton')} onAction={() => router.push(ROUTES.login)} />;
  if (q.isPending) return <LoadingState layout="list" count={5} />;
  if (q.isError || !view) return <ErrorState message={q.error?.message} onRetry={() => void q.refetch()} />;
  if (view.items.length === 0) return <EmptyState icon="gamepad" title={t('gameShop.bag.empty')} description={t('gameShop.bag.emptyLine')} actionLabel={t('gameShop.bag.toStore')} onAction={onStore} />;

  const shelves = SHELF_IDS.filter((s) => view.games.some((g) => shelfOf(g.gameId) === s));
  const shown = shelf && shelves.includes(shelf) ? view.games.filter((g) => shelfOf(g.gameId) === shelf) : view.games;
  const without = games.length - view.games.length;
  const { frame, title, badge } = view.profile;
  const openItem = (i: BagItem) => router.push(profileSlotOf(i) ? ROUTES.gameBagProfile : ROUTES.gameShopItem(i.gameId, i.id, 'bag'));
  return (
    <>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
        <Image source={ART.chest} accessibilityIgnoresInvertColors style={{ width: 64, height: 64 }} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text variant="heading">{t('gameShop.bag.count', { count: view.items.length })}</Text>
          <Text variant="caption" tone="secondary">{t('gameShop.bag.inGames', { count: view.games.length })}</Text>
        </View>
      </Card>

      <SectionHeader flush title={t('gameShop.bag.recent')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: layout.screenPadding }} style={{ marginHorizontal: -layout.screenPadding }}>
        {view.items.slice(0, 10).map((i) => (
          <Pressable key={i.id} accessibilityRole="button" accessibilityLabel={[labels.item(i.id), labels.scope(i.gameId), isFresh(i, now) ? t('gameShop.bag.fresh') : ''].filter(Boolean).join(', ')} onPress={() => openItem(i)} style={({ pressed }) => ({ width: 112, gap: 4, opacity: pressed ? 0.8 : 1 })}>
            <BagItemArt item={i} width={112} />
            {isFresh(i, now) ? <View style={{ position: 'absolute', start: 6, top: 6 }}><Badge label={t('gameShop.bag.fresh')} tone="primary" /></View> : null}
            <Text variant="captionStrong" numberOfLines={1}>{labels.item(i.id)}</Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>{profileSlotOf(i) ? labels.slot(i.globalSlot ?? i.slot) : labels.scope(i.gameId)}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <ListGroup>
        <ListRow
          leading={<Avatar name={me?.displayName || me?.username || ''} uri={me?.avatarUrl} userId={userId} size={52} />}
          title={t('gameShop.bag.profile')}
          subtitle={t('gameShop.bag.profileLine', { frames: formatNumber(frame.length), titles: formatNumber(title.length), badges: formatNumber(badge.length) })}
          onPress={() => router.push(ROUTES.gameBagProfile)}
        />
      </ListGroup>

      {view.games.length > 0 ? <SectionHeader flush title={t('gameShop.bag.games')} /> : null}
      {shelves.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: layout.screenPadding }} style={{ marginHorizontal: -layout.screenPadding }}>
          <Chip label={t('gameShop.bag.all')} selected={shelf === null} onPress={() => setShelf(null)} />
          {shelves.map((s) => <Chip key={s} label={t(`games.shelves.${s}`)} selected={shelf === s} onPress={() => setShelf(s)} />)}
        </ScrollView>
      ) : null}
      <View style={{ gap: 10 }}>{shown.map((g) => <GameRow key={g.gameId} game={g} />)}</View>

      {without > 0 ? (
        <Pressable accessibilityRole="button" onPress={onStore} style={{ minHeight: 56, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.xl, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, justifyContent: 'center', alignItems: 'center', gap: 2 }}>
          <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{t('gameShop.bag.without', { count: without })}</Text>
          <Text variant="captionStrong" style={{ color: colors.primaryInk }}>{t('gameShop.bag.toStore')}</Text>
        </Pressable>
      ) : null}
    </>
  );
}

/** One game: how much of what can be worn there is mine, and what I wear there now. */
function GameRow({ game }: { game: BagGame }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const labels = useEconomyLabels();
  const numbers = t('gameShop.bag.share', { owned: formatNumber(game.owned), total: formatNumber(game.total) });
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={`${labels.scope(game.gameId)}, ${numbers}`} onPress={() => router.push(ROUTES.gameShop(game.gameId, 'bag'))}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.xl, backgroundColor: colors.surface, borderBottomWidth: 4, borderBottomColor: colors.edge, opacity: pressed ? 0.8 : 1 })}
    >
      <GameThumb gameId={game.gameId} size={54} />
      <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
        <Text variant="bodyStrong" numberOfLines={1}>{labels.scope(game.gameId)}</Text>
        <ProgressBar value={game.total ? game.owned / game.total : 0} height={7} />
        <Text variant="caption" tone="secondary" numberOfLines={1}>{numbers}</Text>
      </View>
      {game.worn.length > 0 ? <View style={{ flexDirection: 'row', gap: 4 }}>{game.worn.slice(0, 3).map((i) => <BagItemArt key={i.id} item={i} width={38} radius={9} />)}</View> : null}
    </Pressable>
  );
}
