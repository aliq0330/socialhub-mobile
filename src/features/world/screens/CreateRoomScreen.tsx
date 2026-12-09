import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Chip, Notice, Screen, Text, TextField } from '@/shared/components';

import type { RoomSummary } from '../engine/ports';
import { worldLayouts } from '../layouts';
import { useWorldContext } from '../hooks';
import { useWorldSessionStore } from '../store/worldSessionStore';
import { translate, useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({ gap: { gap: t.spacing.lg }, row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm } });
const ACCESS: ReadonlyArray<{ id: RoomSummary['access']; label: string }> = [
  { id: 'public', get label() { return translate('common.shared.public'); } },
  { id: 'friends', get label() { return translate('multiplayer.createRoomScreen.friendsOnly'); } },
  { id: 'invite', get label() { return translate('common.shared.inviteOnly'); } },
  { id: 'password', get label() { return translate('common.shared.password'); } },
];

/** Create a room in a venue. Capacity and access are validated again by the backend. */
export function CreateRoomScreen({ venueId }: { venueId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { services, me } = useWorldContext();
  const setJoined = useWorldSessionStore((s) => s.setJoined);
  const layout = worldLayouts.get(venueId);
  const [name, setName] = useState(t('multiplayer.createRoomScreen.sRoom', { displayName: me.displayName }));
  const [capacity, setCapacity] = useState(String(layout?.capacity.default ?? 10));
  const [access, setAccess] = useState<RoomSummary['access']>('public');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!layout) return <Notice tone="error" title={t('multiplayer.createRoomScreen.unknownPlace')} message={t('multiplayer.createRoomScreen.venueMapYet')} />;

  const submit = async () => {
    const cap = Number.parseInt(capacity, 10);
    if (name.trim().length < 1) return setError(t('multiplayer.createRoomScreen.giveRoomName'));
    if (!Number.isInteger(cap) || cap < 2 || cap > layout.capacity.max) return setError(t('multiplayer.createRoomScreen.capacityMustBetween2', { max: layout.capacity.max }));
    if (access === 'password' && password.length < 4) return setError(t('multiplayer.createRoomScreen.choosePasswordLeast4Characters'));
    setBusy(true);
    setError(null);
    const r = await services.rooms.createRoom({ venueId, name: name.trim(), capacity: cap, access, ...(access === 'password' ? { password } : {}) });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setJoined(r.value, access === 'password' ? password : null);
    router.replace(ROUTES.worldRoom(r.value.room.id));
  };

  return (
    <Screen>
      <View style={styles.gap}>
        <TextField label={t('common.shared.roomName')} value={name} onChangeText={setName} maxLength={60} />
        <TextField label={t('multiplayer.createRoomScreen.capacity2', { max: layout.capacity.max })} value={capacity} onChangeText={setCapacity} keyboardType="number-pad" />
        {Number.parseInt(capacity, 10) > 25 ? (
          <Notice tone="warning" title={t('multiplayer.createRoomScreen.largeRoom')} message={t('multiplayer.createRoomScreen.roomsAbove25PeopleBeen')} />
        ) : null}
        <Text variant="bodyStrong">{t('multiplayer.createRoomScreen.whoJoin')}</Text>
        <View style={styles.row}>
          {ACCESS.map((a) => (
            <Chip key={a.id} label={a.label} selected={access === a.id} onPress={() => setAccess(a.id)} />
          ))}
        </View>
        {access === 'password' ? <TextField label={t('common.shared.password')} value={password} onChangeText={setPassword} secure /> : null}
        {error ? <Notice tone="error" title={t('multiplayer.createRoomScreen.couldCreateRoom')} message={error} /> : null}
        <Button label={t('multiplayer.createRoomScreen.createEnter')} icon="enter-outline" loading={busy} onPress={() => void submit()} />
      </View>
    </Screen>
  );
}
