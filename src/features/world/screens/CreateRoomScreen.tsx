import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { venueCardArt } from '@/core/venueArt';
import { useFriends } from '@/features/friends';
import { useOpenVenueTypes } from '@/features/venues';
import { newId } from '@/shared/utils/id';
import { ActionMenu, Button, IconButton, ImageTile, ListGroup, ListRow, Notice, Screen, SectionHeader, Segmented, Text, TextField, Toggle } from '@/shared/components';

import type { RoomSummary } from '../engine/ports';
import { worldLayouts } from '../layouts';
import { HoursPicker, WalletLine } from '../components/RoomTime';
import { costsNothing, hoursPrice, useRoomPrices, useWorldContext } from '../hooks';
import { useWorldSessionStore } from '../store/worldSessionStore';

/** The most friends one new room invites on its own. */
const INVITE_LIMIT = 30;

const createStyles = (t: Theme) => ({
  stepper: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  count: { minWidth: 24, textAlign: 'center' as const, color: t.colors.text, fontSize: 16, fontWeight: '700' as const },
});

/**
 * Create a room in a venue. Capacity and access are validated again by the backend. A password can be set afterwards in
 * the room's settings.
 */
export function CreateRoomScreen({ venueId: initialVenue }: { venueId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { services, me, live } = useWorldContext();
  const setJoined = useWorldSessionStore((s) => s.setJoined);
  const types = useOpenVenueTypes();
  const client = useQueryClient();
  const shop = useRoomPrices();
  const { pending, balance } = shop;
  const [hours, setHours] = useState(1);
  /** One id until it has worked: pressing again after a lost answer is not paid twice. */
  const request = useRef<string | null>(null);
  const friends = useFriends();
  const [venueId, setVenueId] = useState(initialVenue);
  const prices = costsNothing(venueId) ? null : shop.prices;
  const price = hoursPrice(prices, hours);
  const layout = worldLayouts.get(venueId);
  // Until something is typed the name follows my profile, which may still be loading when the page opens.
  const [typed, setName] = useState<string | null>(null);
  const name = typed ?? t('multiplayer.createRoomScreen.sRoom', { displayName: me.displayName });
  const [capacity, setCapacity] = useState(layout?.capacity.default ?? 10);
  const [access, setAccess] = useState<Exclude<RoomSummary['access'], 'password'>>('friends');
  const [invite, setInvite] = useState(true);
  const [chat, setChat] = useState(true);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!layout) return <Screen><Notice tone="error" title={t('multiplayer.createRoomScreen.unknownPlace')} message={t('multiplayer.createRoomScreen.venueMapYet')} /></Screen>;

  const max = layout.capacity.max;
  const size = Math.min(capacity, max);
  const venue = types.find((v) => v.definition.id === venueId)?.definition.name ?? venueId;

  const submit = async () => {
    if (name.trim().length < 1) return setError(t('multiplayer.createRoomScreen.giveRoomName'));
    setBusy(true);
    setError(null);
    request.current ??= newId();
    const r = await services.rooms.createRoom({ venueId, name: name.trim(), capacity: size, access, chat, ...(price !== null ? { hours, request: request.current, expected: price } : {}) });
    if (!r.ok || r.value.room.hostId === me.userId) void client.invalidateQueries({ queryKey: ['economy'] });
    if (!r.ok) {
      if (r.code !== 'network') request.current = null;
      if (r.code === 'price_changed') void client.invalidateQueries({ queryKey: ['world', services.mode, 'prices'] });
      setBusy(false);
      return setError(r.message);
    }
    // The room is open either way: an invitation that fails (blocked, rate limit) does not stop the host going in.
    if (invite && live) await Promise.all((friends.data ?? []).slice(0, INVITE_LIMIT).map((f) => services.admin.invite(r.value.room.id, f.userId)));
    setBusy(false);
    setJoined(r.value);
    router.replace(ROUTES.worldRoom(r.value.room.id));
  };

  return (
    <Screen gap={12} footer={<Button label={price !== null ? t('multiplayer.roomTime.openFor', { count: price }) : t('multiplayer.createRoomScreen.open')} loading={busy} disabled={pending || (price !== null && balance < price)} onPress={() => void submit()} />}>
      <ImageTile source={venueCardArt(venueId)} height={160} title={venue} subtitle={t('multiplayer.createRoomScreen.chosenVenue')} onPress={() => setPicking(true)} accessibilityLabel={t('multiplayer.createRoomScreen.changeVenue', { venue })} />
      <TextField label={t('common.shared.roomName')} icon="pencil" value={name} onChangeText={setName} maxLength={60} />
      {prices ? (
        <>
          <SectionHeader flush title={t('multiplayer.roomTime.howLong')} />
          <HoursPicker hours={hours} onChange={(h) => { request.current = null; setHours(h); }} prices={prices} />
          <Text variant="caption" tone="secondary">{t('multiplayer.roomTime.rule')}</Text>
          <WalletLine balance={balance} price={price ?? 0} />
        </>
      ) : null}
      <SectionHeader flush title={t('multiplayer.createRoomScreen.whoJoin')} />
      <Segmented
        accessibilityLabel={t('multiplayer.createRoomScreen.whoJoin')}
        value={access}
        onChange={setAccess}
        options={[
          { value: 'public', label: t('multiplayer.createRoomScreen.everyone') },
          { value: 'friends', label: t('common.shared.friends') },
          { value: 'invite', label: t('multiplayer.roomsListScreen.invited') },
        ]}
      />
      <ListGroup>
        <ListRow
          icon="people"
          title={t('multiplayer.createRoomScreen.limit')}
          subtitle={t('multiplayer.createRoomScreen.atMost', { max })}
          trailing={
            <View style={styles.stepper}>
              <IconButton icon="minus" label={t('multiplayer.createRoomScreen.less')} disabled={size <= 2} onPress={() => setCapacity(size - 1)} />
              <Text variant="bodyStrong" style={styles.count} accessibilityLiveRegion="polite">
                {size}
              </Text>
              <IconButton icon="plus" label={t('multiplayer.createRoomScreen.more')} disabled={size >= max} onPress={() => setCapacity(size + 1)} />
            </View>
          }
        />
        <ListRow icon="mail" title={t('multiplayer.createRoomScreen.inviteFriends')} subtitle={t('multiplayer.createRoomScreen.inviteFriendsHint')} trailing={<Toggle value={invite} onValueChange={setInvite} accessibilityLabel={t('multiplayer.createRoomScreen.inviteFriends')} />} />
        <ListRow icon="chatbubble-ellipses-outline" title={t('multiplayer.createRoomScreen.chat')} subtitle={chat ? t('multiplayer.createRoomScreen.chatOn') : t('multiplayer.createRoomScreen.chatOff')} trailing={<Toggle value={chat} onValueChange={setChat} accessibilityLabel={t('multiplayer.createRoomScreen.chat')} />} />
      </ListGroup>
      {size > 25 ? <Notice tone="warning" title={t('multiplayer.createRoomScreen.largeRoom')} message={t('multiplayer.createRoomScreen.roomsAbove25PeopleBeen')} /> : null}
      {error ? <Notice tone="error" title={t('multiplayer.createRoomScreen.couldCreateRoom')} message={error} /> : null}
      <ActionMenu
        visible={picking}
        title={t('multiplayer.createRoomScreen.chosenVenue')}
        onClose={() => setPicking(false)}
        actions={types
          .filter((v) => worldLayouts.get(v.definition.id))
          .map((v) => ({
            key: v.definition.id,
            label: v.definition.name,
            selected: v.definition.id === venueId,
            onPress: () => {
              setVenueId(v.definition.id);
              setCapacity(worldLayouts.get(v.definition.id)!.capacity.default);
            },
          }))}
      />
    </Screen>
  );
}
