import { useCallback, useState } from 'react';
import { Image, Pressable, View } from 'react-native';

import { ART } from '@/core/art';
import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useFriends, type Friend } from '@/features/friends';
import { Avatar, Button, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, LoadMore, Notice, Screen, Segmented, Sheet, Text } from '@/shared/components';

import { GiftBurst, type GiftMoment } from '../components/GiftBurst';
import { dayLabel } from '../components/dayLabel';
import { useEconomyLabels } from '../components/economyLabels';
import { useAcceptGift, useEconomyMe, useEconomyUser, useGiftCatalog, useGiftHistory, useSendGift } from '../hooks/useEconomy';
import { giftArt } from '../components/giftArt';
import type { GiftEntry } from '../types/economy';

type Tab = 'received' | 'send';

/**
 * Gifts: accept the ones waiting for you, send one to a friend (the coins are spent atomically on the server; a repeat of the
 * same tap never charges twice), and the history.
 */
export function GiftsScreen() {
  const t = useT();
  const { colors } = useTheme();
  const labels = useEconomyLabels();
  const { live } = useEconomyUser();
  const me = useEconomyMe();
  const catalog = useGiftCatalog();
  const friends = useFriends();
  const history = useGiftHistory('all');
  const send = useSendGift();
  const accept = useAcceptGift();
  const [tab, setTab] = useState<Tab>('received');
  const [friend, setFriend] = useState<Friend | null>(null);
  const [giftId, setGiftId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [burst, setBurst] = useState<GiftMoment | null>(null);
  const endBurst = useCallback(() => setBurst(null), []);

  if (!live) return <Screen><EmptyState icon="log-in-outline" title={t('rewards.economy.signInTitle')} description={t('rewards.economy.signInHint')} /></Screen>;

  const gifts = catalog.data ?? [];
  const all = history.data?.pages.flatMap((p) => p.gifts) ?? [];
  const waiting = all.filter((g) => g.direction === 'received' && !g.seen);
  const past = all.filter((g) => (tab === 'send' ? g.direction === 'sent' : g.direction === 'sent' || g.seen));
  const coins = me.data?.wallet.balance ?? 0;
  const chosen = gifts.find((g) => g.id === giftId);
  const nameOf = (g: GiftEntry) => g.other?.displayName ?? g.other?.username ?? '–';
  const giftOf = (g: { giftId: string; amount: number }) => (g.amount > 1 ? `${labels.gift(g.giftId)} ×${g.amount}` : labels.gift(g.giftId));

  const take = async (g: GiftEntry) => {
    if (!g.other) return;
    setError(null);
    try {
      await accept.mutateAsync({ senderId: g.other.id, giftRequestId: g.id });
      setBurst({ giftId: g.giftId, animation: g.animation, message: t('rewards.gifts.accepted', { gift: labels.gift(g.giftId) }) });
    } catch (e) {
      setError(e instanceof Error ? e.message : t('common.shared.somethingWentWrongPleaseTry'));
    }
  };
  const give = async () => {
    if (!friend || !chosen) return;
    setError(null);
    try {
      await send.mutateAsync({ recipient: friend.userId, giftId: chosen.id, note: null });
      setFriend(null);
      setGiftId(null);
      setBurst({ giftId: chosen.id, animation: chosen.animation, message: t('rewards.gifts.sent', { gift: labels.gift(chosen.id) }) });
    } catch (e) {
      setError(e instanceof Error ? e.message : t('common.shared.somethingWentWrongPleaseTry'));
    }
  };

  return (
    <View style={{ flex: 1 }}>
    <Screen gap={12}>
      <Segmented<Tab> value={tab} onChange={setTab} options={[{ value: 'received', label: t('rewards.gifts.incoming') }, { value: 'send', label: t('rewards.gifts.outgoing') }]} />
      {error && !friend ? <Notice tone="error" message={error} /> : null}
      {history.isPending ? <LoadingState layout="list" count={2} /> : null}
      {history.isError ? <ErrorState message={history.error.message} onRetry={() => void history.refetch()} /> : null}

      {tab === 'received' && waiting.length > 0 ? (
        <ListGroup title={t('rewards.gifts.waiting')}>
          {waiting.map((g) => (
            <ListRow
              key={g.id}
              leading={<Image source={giftArt(g.giftId)} accessibilityIgnoresInvertColors style={{ width: 52, height: 52 }} />}
              title={`${nameOf(g)} · ${giftOf(g)}`}
              subtitle={dayLabel(g.createdAt)}
              trailing={<Button label={t('rewards.login.claim')} compact loading={accept.isPending && accept.variables?.giftRequestId === g.id} onPress={() => void take(g)} />}
            />
          ))}
        </ListGroup>
      ) : null}

      {tab === 'received' && history.data && waiting.length === 0 ? <EmptyState icon="gift" title={t('rewards.gifts.noneWaiting')} description={t('rewards.gifts.noneWaitingText')} /> : null}

      {friends.isPending ? <LoadingState layout="list" count={1} /> : null}
      {friends.data && friends.data.length === 0 ? <EmptyState icon="people-outline" title={t('rewards.gifts.noFriends')} description={t('rewards.gifts.noFriendsHint')} /> : null}
      {friends.data && friends.data.length > 0 ? (
        <ListGroup title={t('rewards.gifts.sendToFriend')}>
          {friends.data.map((f) => (
            <ListRow
              key={f.userId}
              leading={<Avatar name={f.displayName ?? f.username} uri={f.avatarUrl} userId={f.userId} size={44} />}
              title={f.displayName ?? f.username}
              subtitle={t('rewards.gifts.friend')}
              trailing={<Button label={t('rewards.gifts.give')} variant="secondary" compact onPress={() => { setFriend(f); setError(null); setBurst(null); }} />}
            />
          ))}
        </ListGroup>
      ) : null}
      <LoadMore query={friends} />

      {past.length > 0 ? (
        <ListGroup title={t('rewards.gifts.history')}>
          {past.map((g) => (
            <ListRow
              key={`${g.direction}-${g.id}`}
              leading={g.other ? <Avatar name={nameOf(g)} uri={g.other.avatarUrl} userId={g.other.id} size={44} /> : undefined}
              title={t(g.direction === 'sent' ? 'rewards.gifts.toLine' : 'rewards.gifts.fromLine', { gift: giftOf(g), name: nameOf(g) })}
              subtitle={dayLabel(g.createdAt)}
              trailing={<Image source={giftArt(g.giftId)} accessibilityIgnoresInvertColors style={{ width: 40, height: 40 }} />}
            />
          ))}
        </ListGroup>
      ) : null}
      {history.hasNextPage ? <Button label={t('rewards.leaderboard.more')} variant="secondary" loading={history.isFetchingNextPage} onPress={() => void history.fetchNextPage()} /> : null}

      <Sheet scroll visible={friend !== null} title={friend ? (friend.displayName ?? friend.username) : ''} onClose={() => setFriend(null)}>
        <View style={{ gap: 12 }}>
          <Text variant="caption" tone="secondary">{t('rewards.gifts.hint', { coins: formatNumber(coins) })}</Text>
          {catalog.isError ? <ErrorState message={catalog.error.message} onRetry={() => void catalog.refetch()} /> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -5 }} accessibilityRole="radiogroup" accessibilityLabel={t('rewards.gifts.pickGift')}>
            {gifts.map((g) => {
              const on = giftId === g.id;
              return (
                <View key={g.id} style={{ width: '33.33%', padding: 5 }}>
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on, disabled: g.price > coins }}
                    accessibilityLabel={`${labels.gift(g.id)}, ${t('rewards.gifts.cost', { coins: formatNumber(g.price) })}`}
                    onPress={() => setGiftId(g.id)}
                    style={{ alignItems: 'center', paddingTop: 6, paddingBottom: 8, borderRadius: 22, borderWidth: 3, borderColor: on ? colors.primaryInk : 'transparent', backgroundColor: colors.surfaceSecondary, opacity: g.price > coins ? 0.5 : 1 }}
                  >
                    <Image source={giftArt(g.id)} accessibilityIgnoresInvertColors style={{ width: 72, height: 72 }} />
                    <Text variant="captionStrong" numberOfLines={1}>{labels.gift(g.id)}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                      <Image source={ART.coin} accessibilityIgnoresInvertColors style={{ width: 18, height: 18 }} />
                      <Text variant="captionStrong">{formatNumber(g.price)}</Text>
                    </View>
                  </Pressable>
                </View>
              );
            })}
          </View>
          {error ? <Notice tone="error" message={error} /> : null}
          <Button label={t('rewards.gifts.send')} icon="send" disabled={!chosen || chosen.price > coins} loading={send.isPending} onPress={() => void give()} />
        </View>
      </Sheet>
    </Screen>
    {burst ? <GiftBurst key={burst.message} moment={burst} onDone={endBurst} /> : null}
    </View>
  );
}
