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

const createStyles = (t: Theme) => ({ gap: { gap: t.spacing.lg }, row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm } });
const ACCESS: ReadonlyArray<{ id: RoomSummary['access']; label: string }> = [
  { id: 'public', label: 'Public' },
  { id: 'friends', label: 'Friends only' },
  { id: 'invite', label: 'Invite only' },
  { id: 'password', label: 'Password' },
];

/** Create a room in a venue. Capacity and access are validated again by the backend. */
export function CreateRoomScreen({ venueId }: { venueId: string }) {
  const styles = useStyles(createStyles);
  const { services, me } = useWorldContext();
  const setJoined = useWorldSessionStore((s) => s.setJoined);
  const layout = worldLayouts.get(venueId);
  const [name, setName] = useState(`${me.displayName}'s room`);
  const [capacity, setCapacity] = useState(String(layout?.capacity.default ?? 10));
  const [access, setAccess] = useState<RoomSummary['access']>('public');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!layout) return <Notice tone="error" title="Unknown place" message="This venue has no map yet." />;

  const submit = async () => {
    const cap = Number.parseInt(capacity, 10);
    if (name.trim().length < 1) return setError('Give the room a name.');
    if (!Number.isInteger(cap) || cap < 2 || cap > layout.capacity.max) return setError(`Capacity must be between 2 and ${layout.capacity.max}.`);
    if (access === 'password' && password.length < 4) return setError('Choose a password of at least 4 characters.');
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
        <TextField label="Room name" value={name} onChangeText={setName} maxLength={60} />
        <TextField label={`Capacity (2–${layout.capacity.max})`} value={capacity} onChangeText={setCapacity} keyboardType="number-pad" />
        {Number.parseInt(capacity, 10) > 25 ? (
          <Notice tone="warning" title="Large room" message="Rooms above 25 people have not been tested on real phones. Movement may become less smooth." />
        ) : null}
        <Text variant="bodyStrong">Who can join</Text>
        <View style={styles.row}>
          {ACCESS.map((a) => (
            <Chip key={a.id} label={a.label} selected={access === a.id} onPress={() => setAccess(a.id)} />
          ))}
        </View>
        {access === 'password' ? <TextField label="Password" value={password} onChangeText={setPassword} secure /> : null}
        {error ? <Notice tone="error" title="Could not create the room" message={error} /> : null}
        <Button label="Create and enter" icon="enter-outline" loading={busy} onPress={() => void submit()} />
      </View>
    </Screen>
  );
}
