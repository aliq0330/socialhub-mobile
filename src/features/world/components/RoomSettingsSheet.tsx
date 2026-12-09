import { useState } from 'react';
import { View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Button, Chip, Text, TextField } from '@/shared/components';

import { unavailableMedia } from '../engine/media';

import type { RoomSummary } from '../engine/ports';
import type { RoomSettingsInput } from '../services/types';

import { Sheet } from './Sheet';

const createStyles = (t: Theme) => ({ row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm }, gap: { gap: t.spacing.md } });

const ACCESS: ReadonlyArray<{ id: RoomSummary['access']; label: string }> = [
  { id: 'public', label: 'Public' },
  { id: 'friends', label: 'Friends' },
  { id: 'invite', label: 'Invite only' },
  { id: 'password', label: 'Password' },
];

interface Props {
  visible: boolean;
  room: RoomSummary;
  isHost: boolean;
  onClose: () => void;
  onSave: (input: RoomSettingsInput) => Promise<string | null>;
  onCloseRoom: () => Promise<string | null>;
  onLeave: () => void;
}

/** Room settings. Everyone can leave; the host can rename, resize, lock, change access, or close the room. */
export function RoomSettingsSheet({ visible, room, isHost, onClose, onSave, onCloseRoom, onLeave }: Props) {
  const styles = useStyles(createStyles);
  const [name, setName] = useState(room.name);
  const [capacity, setCapacity] = useState(String(room.capacity));
  const [access, setAccess] = useState<RoomSummary['access']>(room.access);
  const [password, setPassword] = useState('');
  const [locked, setLocked] = useState(room.status === 'locked');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const cap = Number.parseInt(capacity, 10);
    if (!Number.isInteger(cap) || cap < 2 || cap > 200) return setError('Capacity must be between 2 and 200.');
    if (access === 'password' && room.access !== 'password' && password.length < 4) return setError('Choose a password of at least 4 characters.');
    setBusy(true);
    const err = await onSave({ name: name.trim(), capacity: cap, access, status: locked ? 'locked' : 'open', ...(access === 'password' && password ? { password } : {}) });
    setBusy(false);
    setError(err);
    if (!err) onClose();
  };

  return (
    <Sheet visible={visible} title="Room settings" onClose={onClose}>
      <View style={styles.gap}>
        <Text tone="muted">
          {room.members}/{room.capacity} people · {isHost ? 'You are the host' : 'Only the host can change settings'}
        </Text>
        {isHost ? (
          <>
            <TextField label="Room name" value={name} onChangeText={setName} maxLength={60} />
            <TextField label="Capacity (2–200)" value={capacity} onChangeText={setCapacity} keyboardType="number-pad" />
            <View style={styles.row}>
              {ACCESS.map((a) => (
                <Chip key={a.id} label={a.label} selected={access === a.id} onPress={() => setAccess(a.id)} />
              ))}
            </View>
            {access === 'password' ? <TextField label="Password" value={password} onChangeText={setPassword} secure placeholder={room.access === 'password' ? 'Leave empty to keep the current one' : ''} /> : null}
            <View style={styles.row}>
              <Chip label={locked ? 'Locked: nobody new can join' : 'Open to join'} selected={locked} onPress={() => setLocked((v) => !v)} />
            </View>
            {error ? <Text tone="danger">{error}</Text> : null}
            <Button label="Save settings" loading={busy} onPress={() => void save()} />
            <Button
              label="Close room for everyone"
              variant="secondary"
              icon="trash-outline"
              onPress={async () => {
                setBusy(true);
                const err = await onCloseRoom();
                setBusy(false);
                setError(err);
              }}
            />
          </>
        ) : null}
        <View style={styles.row}>
          <Chip label="Microphone: not available" selected={false} onPress={() => undefined} />
          <Chip label="Camera: not available" selected={false} onPress={() => undefined} />
        </View>
        <Text variant="caption" tone="muted">
          {unavailableMedia.capabilities.reason}
        </Text>
        <Button label="Leave room" variant={isHost ? 'ghost' : 'secondary'} icon="exit-outline" onPress={onLeave} />
      </View>
    </Sheet>
  );
}
