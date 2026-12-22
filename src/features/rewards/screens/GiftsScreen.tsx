import { useState } from 'react';
import { View } from 'react-native';
import Animated, { ZoomIn, useReducedMotion } from 'react-native-reanimated';

import { formatNumber, useT, useTDynamic } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useFriendsList, type Friend } from '@/features/friends';
import { Avatar, Button, Chip, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, Notice, Screen, Segmented, Sheet, Text } from '@/shared/components';

import { dayLabel } from '../components/dayLabel';
import { useEconomyLabels } from '../components/economyLabels';
import { useAcceptGift, useEconomyMe, useEconomyUser, useGiftCatalog, useGiftHistory, useSendGift } from '../hooks/useEconomy';
import type { GiftEntry } from '../types/economy';

type Tab = 'received' | 'send';

/**
 * Gifts: accept the ones waiting for you, send one to a friend (the coins are spent atomically on the server; a repeat of the
 * same tap never charges twice), and the history.
 */
export function GiftsScreen() {
  const t = useT();
  const td = useTDynamic();
  const { colors } = useTheme();
  const labels = useEconomyLabels();
  const reduce = useReducedMotion();
  const { live } = useEconomyUser();
  const me = useEconomyMe();
  const catalog = useGiftCatalog();
  const friends = useFriendsList();
  const history = useGiftHistory('all');
  const send = useSendGift();
  const accept = useAcceptGift();
  const [tab, setTab] = useState<Tab>('received');
  const [friend, setFriend] = useState<Friend | null>(null);
  const [giftId, setGiftId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [burst, setBurst] = useState<{ animation: string; message: string } | null>(null);

  if (!live) return <Screen><EmptyState icon="log-in-outline" title={t('rewards.economy.signInTitle')} description={t('rewards.economy.signInHint')} /></Screen>;

  const gifts = catalog.data ?? [];
  const all = history.data?.pages.flatMap((p) => p.gifts) ?? [];
  const waiting = all.filter((g) => g.direction === 'received' && !g.seen);
  const past = all.filter((g) => (tab === 'send' ? g.direction === 'sent' : g.direction === 'sent' || g.seen));
  const coins = me.data?.wallet.balance ?? 0;
  const chosen = gifts.find((g) => g.id === giftId);
  const nameOf = (g: GiftEntry) => g.other?.displayName ?? g.other?.username ?? '–';
  const tones = [colors.covers.words, colors.covers.memory, colors.covers.trivia];

  const take = async (g: GiftEntry) => {
    if (!g.other) return;
    setError(null);
    try {
      await accept.mutateAsync({ senderId: g.other.id, giftRequestId: g.id });
      setBurst({ animation: g.animation, message: t('rewards.gifts.accepted', { gift: labels.gift(g.giftId) }) });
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
      setBurst({ animation: chosen.animation, message: t('rewards.gifts.sent', { gift: labels.gift(chosen.id) }) });
    } catch (e) {
      setError(e instanceof Error ? e.message : t('common.shared.somethingWentWrongPleaseTry'));
    }
  };

  return (
    <Screen gap={12}>
      <Segmented<Tab> value={tab} onChange={setTab} options={[{ value: 'received', label: t('rewards.gifts.incoming') }, { value: 'send', label: t('rewards.gifts.outgoing') }]} />
      {error && !friend ? <Notice tone="error" message={error} /> : null}
      {burst ? (
        <Animated.View entering={reduce ? undefined : ZoomIn.springify()} style={{ alignItems: 'center', gap: 4 }} accessibilityLiveRegion="polite">
          <Text variant="title">{td(`rewards.gifts.animation.${burst.animation}`, '')}</Text>
          <Text variant="caption" tone="secondary">{burst.message}</Text>
        </Animated.View>
      ) : null}
      {history.isPending ? <LoadingState layout="list" count={2} /> : null}
      {history.isError ? <ErrorState message={history.error.message} onRetry={() => void history.refetch()} /> : null}

      {tab === 'received' && waiting.length > 0 ? (
        <ListGroup title={t('rewards.gifts.waiting')}>
          {waiting.map((g, i) => (
            <ListRow
              key={g.id}
              icon="gift"
              iconColor={tones[i % tones.length]}
              title={`${nameOf(g)} · ${labels.gift(g.giftId)}`}
              subtitle={dayLabel(g.createdAt)}
              trailing={<Button label={t('rewards.login.claim')} compact loading={accept.isPending && accept.variables?.giftRequestId === g.id} onPress={() => void take(g)} />}
            />
          ))}
        </ListGroup>
      ) : null}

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

      {past.length > 0 ? (
        <ListGroup title={t('rewards.gifts.history')}>
          {past.map((g) => (
            <ListRow
              key={`${g.direction}-${g.id}`}
              leading={g.other ? <Avatar name={nameOf(g)} uri={g.other.avatarUrl} userId={g.other.id} size={44} /> : undefined}
              title={t(g.direction === 'sent' ? 'rewards.gifts.toLine' : 'rewards.gifts.fromLine', { gift: labels.gift(g.giftId), name: nameOf(g) })}
              subtitle={dayLabel(g.createdAt)}
            />
          ))}
        </ListGroup>
      ) : null}
      {history.hasNextPage ? <Button label={t('rewards.leaderboard.more')} variant="secondary" loading={history.isFetchingNextPage} onPress={() => void history.fetchNextPage()} /> : null}

      <Sheet visible={friend !== null} title={friend ? (friend.displayName ?? friend.username) : ''} onClose={() => setFriend(null)}>
        <View style={{ gap: 12 }}>
          <Text variant="caption" tone="secondary">{t('rewards.gifts.hint', { coins: formatNumber(coins) })}</Text>
          {catalog.isError ? <ErrorState message={catalog.error.message} onRetry={() => void catalog.refetch()} /> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {gifts.map((g) => <Chip key={g.id} label={`${labels.gift(g.id)} · ${formatNumber(g.price)}`} icon="gift" selected={giftId === g.id} onPress={() => setGiftId(g.id)} />)}
          </View>
          {error ? <Notice tone="error" message={error} /> : null}
          <Button label={t('rewards.gifts.send')} icon="send" disabled={!chosen || chosen.price > coins} loading={send.isPending} onPress={() => void give()} />
        </View>
      </Sheet>
    </Screen>
  );
}
