import { Stack, router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useMyProfile } from '@/features/account/public';
import { useEconomyLabels, useEconomyUser, useEquip, useMyBag, useUnequip } from '@/features/rewards';
import { Avatar, Button, Card, Chip, EmptyState, ErrorState, Icon, LoadingState, NavBar, Notice, Screen, SectionHeader, Text } from '@/shared/components';

import { bagView, type ProfileSlot } from './bag';
import { BagItemArt } from './BagItemArt';

/** What of my things everybody sees with my profile: the frame around my picture, my title and my badge. A tap changes it at once. */
export function BagProfileScreen() {
  const t = useT();
  const { colors, layout } = useTheme();
  const labels = useEconomyLabels();
  const { live } = useEconomyUser();
  const me = useMyProfile().data;
  const q = useMyBag();
  const equip = useEquip();
  const unequip = useUnequip();
  const [refused, setRefused] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  const size = Math.floor((Math.min(width, 560) - layout.screenPadding * 2 - 20) / 3);
  const mine = q.data ? bagView(q.data, []).profile : null;
  const busy = equip.isPending || unequip.isPending;
  const on = (slot: ProfileSlot) => mine?.[slot].find((i) => i.onProfile) ?? null;
  const choose = async (slot: ProfileSlot, id: string | null) => {
    setRefused(null);
    try {
      if (id) await equip.mutateAsync({ itemId: id, scope: 'global' });
      else await unequip.mutateAsync({ scope: 'global', slot });
    } catch (e) {
      setRefused(e instanceof Error ? e.message : t('gameShop.wearRefused'));
    }
  };
  const tile = (key: string, chosen: boolean, name: string, press: () => void, picture: ReactNode) => (
    <View key={key} style={{ width: size, gap: 4 }}>
      <Pressable accessibilityRole="radio" accessibilityState={{ checked: chosen, selected: chosen }} accessibilityLabel={name} disabled={busy || chosen} onPress={press} style={{ borderRadius: 18, borderWidth: 3, borderColor: chosen ? colors.primary : 'transparent' }}>{picture}</Pressable>
      <Text variant="captionStrong" numberOfLines={1} style={{ textAlign: 'center' }}>{name}</Text>
    </View>
  );
  const none = <View style={{ height: Math.round((size - 6) * 0.78), borderRadius: 14, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}><Icon name="ban" size={24} color={colors.textSecondary} /></View>;
  const pictures = (slot: 'frame' | 'badge') => (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {tile('none', !on(slot), t('gameShop.bag.none'), () => void choose(slot, null), none)}
      {mine![slot].map((i) => tile(i.id, i.onProfile, labels.item(i.id), () => void choose(slot, i.id), <BagItemArt item={i} width={size - 6} />))}
    </View>
  );
  const nothing = <Text variant="body" tone="secondary">{t('gameShop.bag.nothingYet')}</Text>;
  const title = on('title');
  return (
    <Screen safeTop gap={14} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Stack.Screen options={{ headerShown: false }} />
      <NavBar title={t('gameShop.bag.profile')} />
      {!live ? <EmptyState icon="login" title={t('rewards.economy.signInTitle')} description={t('rewards.economy.signInHint')} actionLabel={t('gameShop.signInButton')} onAction={() => router.push(ROUTES.login)} />
        : q.isPending ? <LoadingState layout="list" count={4} />
          : q.isError || !mine ? <ErrorState message={q.error?.message} onRetry={() => void q.refetch()} /> : (
            <>
              <Card style={{ alignItems: 'center', gap: 6, paddingVertical: 22 }}>
                <Avatar name={me?.displayName || me?.username || ''} uri={me?.avatarUrl} userId={me?.id} frame={on('frame')?.id} size={124} />
                <Text variant="heading" numberOfLines={1} style={{ marginTop: 10 }}>{me?.displayName || me?.username || ''}</Text>
                {title ? <Text variant="captionStrong" tone="secondary">{labels.item(title.id)}</Text> : null}
              </Card>
              {refused ? <Notice tone="error" message={refused} /> : null}
              <SectionHeader flush title={labels.slot('frame')} />
              {mine.frame.length > 0 ? pictures('frame') : nothing}
              <Button label={t('gameShop.frames')} icon="sparkles" variant="secondary" compact onPress={() => router.push(ROUTES.rewardsItems('global'))} />
              <SectionHeader flush title={labels.slot('title')} />
              {mine.title.length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Chip label={t('gameShop.bag.none')} selected={!title} onPress={busy || !title ? undefined : () => void choose('title', null)} />
                  {mine.title.map((i) => <Chip key={i.id} label={labels.item(i.id)} selected={i.onProfile} onPress={busy || i.onProfile ? undefined : () => void choose('title', i.id)} />)}
                </View>
              ) : nothing}
              <SectionHeader flush title={labels.slot('badge')} />
              {mine.badge.length > 0 ? pictures('badge') : nothing}
            </>
          )}
    </Screen>
  );
}
