import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import type { ChatPanelProps } from '@/features/chat/public';
import { useFriendsAmong } from '@/features/friends';
import { Avatar, Button, Coins, Notice, Skeleton, Text, TextField } from '@/shared/components';
import { tapFeedback } from '@/shared/utils/haptics';

import { useEconomyLabels } from '../components/economyLabels';
import { giftArt } from '../components/giftArt';
import { useEconomyMe, useGiftCatalog, useSendChatGift } from '../hooks/useEconomy';

const NOTE_MAX = 140;

const createStyles = (t: Theme) => ({
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, minHeight: 44, marginBottom: 6 },
  coins: { height: 40, justifyContent: 'center' as const, paddingHorizontal: 12, borderRadius: 20, backgroundColor: t.colors.surfaceSecondary },
  person: { width: 72, alignItems: 'center' as const, gap: 4, paddingVertical: 6 },
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, margin: -4, marginBottom: 6 },
  cell: { width: '25%' as const, padding: 4 },
  gift: { alignItems: 'center' as const, paddingTop: 6, paddingBottom: 8, borderRadius: 20, borderWidth: 3, borderColor: 'transparent', backgroundColor: t.colors.surfaceSecondary },
  chosen: { borderColor: t.colors.primaryInk },
});

/** The seven gifts, in the place of the keyboard: straight to the one person of the chat, in a group first to whom. The card stands in the chat (docs/CHAT-GAMES.md). */
export function GiftPanel({ conversationId, group, people, onSent, onClose }: ChatPanelProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const labels = useEconomyLabels();
  const catalog = useGiftCatalog();
  const me = useEconomyMe();
  const send = useSendChatGift(conversationId);
  const friends = useFriendsAmong(people.map((p) => p.userId));
  const [to, setTo] = useState<string | null>(null);
  const [giftId, setGiftId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mayGet = new Set(friends.data?.map((f) => f.userId));
  const nameOf = (p: { displayName: string | null; username: string }) => p.displayName ?? p.username;
  const person = people.find((p) => p.userId === (group ? to : people[0]?.userId));
  const allowed = person !== undefined && mayGet.has(person.userId);
  const coins = me.data?.wallet.balance ?? 0;
  const gifts = [...(catalog.data ?? [])].sort((a, b) => a.price - b.price);
  const gift = gifts.find((g) => g.id === giftId);
  const short = gift !== undefined && gift.price > coins;
  // Friends first: only they can be given something.
  const order = [...people].sort((a, b) => Number(mayGet.has(b.userId)) - Number(mayGet.has(a.userId)));

  const give = () => {
    if (!person || !gift) return;
    setError(null);
    const words = `🎁 ${labels.gift(gift.id)}`;
    send.mutate({ recipient: person.userId, giftId: gift.id, note: note.trim() || null, words }, {
      onSuccess: () => { tapFeedback('medium'); onSent(); onClose(); },
      onError: (e) => setError(e.message),
    });
  };
  return (
    <View>
      <View style={styles.head}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="heading" numberOfLines={1} style={{ fontSize: 18, lineHeight: 24 }}>{group || !person ? t('rewards.inChat.title') : t('rewards.inChat.for', { name: nameOf(person) })}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>{group ? t('rewards.inChat.toWhom') : t('rewards.inChat.hint')}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`${t('rewards.wallet.title')}, ${t('rewards.gifts.cost', { coins: formatNumber(coins) })}`} onPress={() => router.push(ROUTES.rewardsWallet)} style={({ pressed }) => [styles.coins, { opacity: pressed ? 0.7 : 1 }]}>
          <Coins value={coins} />
        </Pressable>
      </View>
      {group ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" accessibilityRole="radiogroup" accessibilityLabel={t('rewards.inChat.toWhom')} style={{ marginHorizontal: -14, marginBottom: 6 }} contentContainerStyle={{ paddingHorizontal: 10 }}>
          {order.map((p) => {
            const friend = mayGet.has(p.userId);
            const on = to === p.userId;
            return (
              <Pressable key={p.userId} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: !friend }} accessibilityLabel={nameOf(p)} disabled={!friend} onPress={() => setTo(p.userId)} style={[styles.person, { opacity: friend ? 1 : 0.4 }]}>
                <Avatar name={nameOf(p)} userId={p.userId} uri={p.avatarUrl} size={48} ring={on} />
                <Text variant={on ? 'captionStrong' : 'caption'} numberOfLines={1} style={{ fontSize: 12 }}>{nameOf(p)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      {friends.isSuccess && (group ? mayGet.size === 0 : !allowed) ? <View style={{ marginBottom: 8 }}><Notice tone="info" message={t(group ? 'rewards.inChat.noFriendHere' : 'rewards.gifts.noFriendsHint')} /></View> : null}
      <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={t('rewards.gifts.pickGift')}>
        {catalog.isPending ? [0, 1, 2, 3].map((n) => <View key={n} style={styles.cell}><Skeleton height={112} /></View>) : null}
        {gifts.map((g) => {
          const on = giftId === g.id;
          return (
            <View key={g.id} style={styles.cell}>
              <Pressable
                accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${labels.gift(g.id)}, ${t('rewards.gifts.cost', { coins: formatNumber(g.price) })}`}
                onPress={() => { tapFeedback(); setGiftId(g.id); }}
                style={({ pressed }) => [styles.gift, on ? styles.chosen : null, { opacity: g.price > coins ? 0.5 : 1, transform: pressed ? [{ scale: 0.95 }] : [] }]}
              >
                <Image source={giftArt(g.id)} accessibilityIgnoresInvertColors style={{ width: 60, height: 60 }} />
                <Text variant="captionStrong" numberOfLines={1} style={{ fontSize: 12 }}>{labels.gift(g.id)}</Text>
                <Coins value={g.price} size={14} color={colors.textSecondary} />
              </Pressable>
            </View>
          );
        })}
      </View>
      {catalog.isError ? <Notice tone="error" message={catalog.error.message} /> : null}
      <View style={{ gap: 10 }}>
        <TextField label={t('rewards.inChat.note')} placeholder={t('rewards.inChat.notePlaceholder')} value={note} onChangeText={setNote} maxLength={NOTE_MAX} returnKeyType="done" />
        {error ? <Notice tone="error" message={error} /> : null}
        <Button
          label={short ? t('rewards.errors.notEnoughCoins') : gift ? t('rewards.inChat.give', { gift: labels.gift(gift.id), coins: formatNumber(gift.price) }) : t('rewards.gifts.pickGift')}
          icon={gift && !short ? 'gift' : undefined} disabled={!gift || short || !allowed} loading={send.isPending} onPress={give}
        />
      </View>
    </View>
  );
}
