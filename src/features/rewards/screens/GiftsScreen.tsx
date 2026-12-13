import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { ZoomIn, useReducedMotion } from 'react-native-reanimated';

import { formatNumber, formatRelative, useT, useTDynamic } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { useFriendsList } from '@/features/friends';
import { Avatar, Badge, Button, Card, Chip, EmptyState, ErrorState, ListItem, LoadingState, Notice, Screen, SectionHeader, Text } from '@/shared/components';

import { RARITY_TONE, useEconomyLabels } from '../components/economyLabels';
import { useEconomyMe, useEconomyUser, useGiftCatalog, useGiftHistory, useMarkGiftsSeen, useSendGift } from '../hooks/useEconomy';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.lg },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  burst: { alignItems: 'center' as const, gap: t.spacing.xs, paddingVertical: t.spacing.md },
});

/**
 * Gifts: pick a friend and a gift, send it (coins are spent atomically on the server; a repeat of the same tap never charges twice),
 * and see the history. Only friends can be gifted. A gift is a keepsake with an animation: the receiver gets a notification.
 */
export function GiftsScreen() {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const labels = useEconomyLabels();
  const reduce = useReducedMotion();
  const { live } = useEconomyUser();
  const me = useEconomyMe();
  const catalog = useGiftCatalog();
  const friends = useFriendsList();
  const history = useGiftHistory('all');
  const send = useSendGift();
  const seen = useMarkGiftsSeen();
  const [friendId, setFriendId] = useState<string | null>(null);
  const [giftId, setGiftId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  const unseen = history.data?.pages[0]?.unseen ?? 0;
  useEffect(() => {
    if (unseen > 0 && !seen.isPending) seen.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unseen]);

  if (!live) return <Screen><EmptyState icon="log-in-outline" title={t('rewards.economy.signInTitle')} description={t('rewards.economy.signInHint')} /></Screen>;

  const gifts = catalog.data ?? [];
  const friendList = friends.data ?? [];
  const chosen = gifts.find((g) => g.id === giftId);
  const coins = me.data?.wallet.balance ?? 0;

  const onSend = async () => {
    if (!friendId || !giftId) return;
    setNotice(null);
    setSent(null);
    try {
      await send.mutateAsync({ recipient: friendId, giftId, note: null });
      setSent(giftId);
      setNotice({ tone: 'success', message: t('rewards.gifts.sent', { gift: labels.gift(giftId) }) });
    } catch (e) {
      setNotice({ tone: 'error', message: e instanceof Error ? e.message : t('common.shared.somethingWentWrongPleaseTry') });
    }
  };

  return (
    <Screen>
      <View style={styles.gap}>
        <Text variant="caption" tone="secondary">{t('rewards.gifts.hint', { coins: formatNumber(coins) })}</Text>
        <View>
          <SectionHeader title={t('rewards.gifts.pickGift')} />
          {catalog.isPending ? <LoadingState layout="list" count={1} /> : null}
          {catalog.isError ? <ErrorState message={catalog.error.message} onRetry={() => void catalog.refetch()} /> : null}
          <View style={styles.chips}>
            {gifts.map((g) => <Chip key={g.id} label={`${labels.gift(g.id)} · ${formatNumber(g.price)}`} icon="gift-outline" selected={giftId === g.id} onPress={() => setGiftId(g.id)} />)}
          </View>
        </View>
        <View>
          <SectionHeader title={t('rewards.gifts.pickFriend')} />
          {friends.isPending ? <LoadingState layout="list" count={1} /> : null}
          {friends.data && friendList.length === 0 ? <EmptyState icon="people-outline" title={t('rewards.gifts.noFriends')} description={t('rewards.gifts.noFriendsHint')} /> : null}
          <View style={styles.chips}>
            {friendList.map((f) => <Chip key={f.userId} label={f.displayName ?? f.username} selected={friendId === f.userId} onPress={() => setFriendId(f.userId)} />)}
          </View>
        </View>
        {chosen ? <Badge label={t('rewards.gifts.cost', { coins: formatNumber(chosen.price) })} tone={RARITY_TONE[chosen.rarity]} icon="cash-outline" /> : null}
        <Button label={t('rewards.gifts.send')} icon="paper-plane-outline" disabled={!friendId || !giftId || (chosen ? chosen.price > coins : false)} loading={send.isPending} onPress={() => void onSend()} />
        {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}
        {sent ? (
          <Animated.View entering={reduce ? undefined : ZoomIn.springify()} style={styles.burst} accessibilityLiveRegion="polite">
            <Text variant="title">{td(`rewards.gifts.animation.${gifts.find((g) => g.id === sent)?.animation ?? 'default'}`, '')}</Text>
          </Animated.View>
        ) : null}
        <View>
          <SectionHeader title={t('rewards.gifts.history')} />
          {history.isPending ? <LoadingState layout="list" count={2} /> : null}
          {history.data && history.data.pages.every((p) => p.gifts.length === 0) ? <EmptyState icon="gift-outline" title={t('rewards.gifts.empty')} /> : null}
          <Card>
            {(history.data?.pages.flatMap((p) => p.gifts) ?? []).map((g) => (
              <ListItem
                key={g.id}
                title={t(g.direction === 'sent' ? 'rewards.gifts.toLine' : 'rewards.gifts.fromLine', { gift: labels.gift(g.giftId), name: g.other?.displayName ?? g.other?.username ?? '–' })}
                subtitle={formatRelative(g.createdAt)}
                leading={g.other ? <Avatar name={g.other.displayName ?? g.other.username} uri={g.other.avatarUrl} size={36} /> : undefined}
                trailing={g.direction === 'received' && !g.seen ? <Badge label={t('rewards.gifts.new')} tone="primary" /> : undefined}
              />
            ))}
          </Card>
          {history.hasNextPage ? <Button label={t('rewards.leaderboard.more')} variant="secondary" loading={history.isFetchingNextPage} onPress={() => void history.fetchNextPage()} /> : null}
        </View>
      </View>
    </Screen>
  );
}
