import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { venueCardArt } from '@/core/venueArt';
import { useFriends } from '@/features/friends';
import { useOpenVenueTypes } from '@/features/venues';
import { newId } from '@/shared/utils/id';
import { ActionMenu, Button, ImageTile, ListGroup, ListRow, Notice, Screen, SectionHeader, Segmented, Text, TextField, Toggle } from '@/shared/components';

import type { RoomSummary } from '../engine/ports';
import { SEAT_CHOICES, seatsAtFirst, watchersAtMost } from '../engine/seats';
import { worldLayouts } from '../layouts';
import { WalletLine } from '../components/RoomTime';
import { useRoomPrices, useWorldContext } from '../hooks';
import { useWorldSessionStore } from '../store/worldSessionStore';

/** The most friends one new room invites on its own. */
const INVITE_LIMIT = 30;

/**
 * Opens a room of one's own: who may enter, how many may talk, whether spectators are welcome. Free; only a password costs coins. The backend
 * checks everything again, and the size belongs to the venue.
 */
export function CreateRoomScreen({ venueId: initialVenue }: { venueId: string }) {
  const t = useT();
  const { services, me, live } = useWorldContext();
  const setJoined = useWorldSessionStore((s) => s.setJoined);
  const types = useOpenVenueTypes();
  const client = useQueryClient();
  const { prices, pending, balance } = useRoomPrices();
  /** One id until it has worked: pressing again after a lost answer is not paid twice. */
  const request = useRef<string | null>(null);
  const friends = useFriends();
  const [venueId, setVenueId] = useState(initialVenue);
  const layout = worldLayouts.get(venueId);
  // Until something is typed the name follows my profile, which may still be loading when the page opens.
  const [typed, setName] = useState<string | null>(null);
  const name = typed ?? t('multiplayer.createRoomScreen.sRoom', { displayName: me.displayName });
  const [access, setAccess] = useState<RoomSummary['access']>('public');
  const [password, setPassword] = useState('');
  /** Null: what the venue opens with. */
  const [chosen, setSeats] = useState<number | null>(null);
  const seats = chosen ?? seatsAtFirst(venueId);
  const [seatFree, setSeatFree] = useState(true);
  const [watch, setWatch] = useState(true);
  const price = access === 'password' ? (prices?.room_password ?? null) : null;
  const [invite, setInvite] = useState(true);
  const [chat, setChat] = useState(true);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!layout) return <Screen><Notice tone="error" title={t('multiplayer.createRoomScreen.unknownPlace')} message={t('multiplayer.createRoomScreen.venueMapYet')} /></Screen>;

  const people = layout.capacity.default;
  const venue = types.find((v) => v.definition.id === venueId)?.definition.name ?? venueId;

  const submit = async () => {
    if (name.trim().length < 1) return setError(t('multiplayer.createRoomScreen.giveRoomName'));
    if (access === 'password' && password.length < 4) return setError(t('multiplayer.createRoomScreen.passwordTooShort'));
    setBusy(true);
    setError(null);
    request.current ??= newId();
    const r = await services.rooms.createRoom({ venueId, name: name.trim(), capacity: people, access, chat, seats, seatFree, watch, request: request.current, expected: price ?? 0, ...(access === 'password' ? { password } : {}) });
    if (price !== null) void client.invalidateQueries({ queryKey: ['economy'] });
    if (!r.ok) {
      if (r.code !== 'network') request.current = null;
      if (r.code === 'price_changed') void client.invalidateQueries({ queryKey: ['world', services.mode, 'prices'] });
      setBusy(false);
      return setError(r.message);
    }
    // The room is open either way: an invitation that fails (blocked, rate limit) does not stop the host going in.
    if (invite && live) await Promise.all((friends.data ?? []).slice(0, INVITE_LIMIT).map((f) => services.admin.invite(r.value.room.id, f.userId)));
    setBusy(false);
    setJoined(r.value, access === 'password' ? password : null);
    router.replace(ROUTES.worldRoom(r.value.room.id));
  };

  return (
    <Screen gap={12} footer={<Button label={price !== null ? t('multiplayer.createRoomScreen.passwordPrice', { count: price }) : t('multiplayer.createRoomScreen.open')} loading={busy} disabled={(access === 'password' && pending) || (price !== null && balance < price)} onPress={() => void submit()} />}>
      <ImageTile source={venueCardArt(venueId)} height={160} title={venue} subtitle={t('multiplayer.createRoomScreen.size', { people, watchers: watchersAtMost(venueId) })} onPress={() => setPicking(true)} accessibilityLabel={t('multiplayer.createRoomScreen.changeVenue', { venue })} />
      <TextField label={t('common.shared.roomName')} icon="pencil" value={name} onChangeText={setName} maxLength={60} />
      <SectionHeader flush title={t('multiplayer.createRoomScreen.whoJoin')} />
      <Segmented
        accessibilityLabel={t('multiplayer.createRoomScreen.whoJoin')}
        value={access}
        onChange={setAccess}
        options={[
          { value: 'public', label: t('multiplayer.createRoomScreen.everyone') },
          { value: 'friends', label: t('common.shared.friends') },
          { value: 'invite', label: t('multiplayer.roomsListScreen.invited') },
          { value: 'password', label: t('multiplayer.roomsListScreen.password') },
        ]}
      />
      {access === 'password' ? <TextField label={t('common.shared.password')} value={password} onChangeText={setPassword} secure maxLength={64} /> : null}
      {price !== null ? <WalletLine balance={balance} price={price} /> : null}
      {venueId === 'wedding-registry-office' ? null : (
        <>
          <SectionHeader flush title={t('multiplayer.seats.title')} />
          <Segmented accessibilityLabel={t('multiplayer.seats.count')} value={String(seats)} onChange={(v) => setSeats(Number(v))} options={SEAT_CHOICES.map((n) => ({ value: String(n), label: String(n) }))} />
          <Text variant="caption" tone="secondary">{t('multiplayer.seats.countHint')}</Text>
        </>
      )}
      <ListGroup>
        <ListRow icon="mic" title={t('multiplayer.seats.freeToggle')} subtitle={t(seatFree ? 'multiplayer.seats.freeOn' : 'multiplayer.seats.freeOff')} trailing={<Toggle value={seatFree} onValueChange={setSeatFree} accessibilityLabel={t('multiplayer.seats.freeToggle')} />} />
        <ListRow icon="eye" title={t('multiplayer.watch.allow')} subtitle={t('multiplayer.watch.allowHint')} trailing={<Toggle value={watch} onValueChange={setWatch} accessibilityLabel={t('multiplayer.watch.allow')} />} />
        <ListRow icon="mail" title={t('multiplayer.createRoomScreen.inviteFriends')} subtitle={t('multiplayer.createRoomScreen.inviteFriendsHint')} trailing={<Toggle value={invite} onValueChange={setInvite} accessibilityLabel={t('multiplayer.createRoomScreen.inviteFriends')} />} />
        <ListRow icon="chatbubble-ellipses-outline" title={t('multiplayer.createRoomScreen.chat')} subtitle={chat ? t('multiplayer.createRoomScreen.chatOn') : t('multiplayer.createRoomScreen.chatOff')} trailing={<Toggle value={chat} onValueChange={setChat} accessibilityLabel={t('multiplayer.createRoomScreen.chat')} />} />
      </ListGroup>
      <Notice tone="info" title={t('multiplayer.createRoomScreen.free')} message={t('multiplayer.createRoomScreen.freeHint')} />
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
              setSeats(null);
            },
          }))}
      />
    </Screen>
  );
}
