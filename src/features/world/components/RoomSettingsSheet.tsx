import { useState } from 'react';
import { View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Button, Chip, Text, TextField, Toggle } from '@/shared/components';

import { unavailableMedia } from '../engine/media';

import type { RoomSummary } from '../engine/ports';
import type { RoomSettingsInput } from '../services/types';

import { Sheet } from './Sheet';
import { translate, useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({ row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm }, gap: { gap: t.spacing.md } });

const ACCESS: ReadonlyArray<{ id: RoomSummary['access']; label: string }> = [
  { id: 'public', get label() { return translate('common.shared.public'); } },
  { id: 'friends', get label() { return translate('common.shared.friends'); } },
  { id: 'invite', get label() { return translate('common.shared.inviteOnly'); } },
  { id: 'password', get label() { return translate('common.shared.password'); } },
];

interface Props {
  visible: boolean;
  room: RoomSummary;
  isHost: boolean;
  /** Frame-rate overlay switch (diagnostics). */
  perf: { on: boolean; toggle: () => void };
  onClose: () => void;
  onSave: (input: RoomSettingsInput) => Promise<string | null>;
  onCloseRoom: () => Promise<string | null>;
  onLeave: () => void;
}

/** Room settings. Everyone can leave; the host can rename, resize, lock, change access, or close the room. */
export function RoomSettingsSheet({ visible, room, isHost, perf, onClose, onSave, onCloseRoom, onLeave }: Props) {
  const t = useT();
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
    if (!Number.isInteger(cap) || cap < 2 || cap > 200) return setError(t('multiplayer.roomSettingsSheet.capacityMustBetween2200'));
    if (access === 'password' && room.access !== 'password' && password.length < 4) return setError(t('multiplayer.roomSettingsSheet.choosePasswordLeast4Characters'));
    setBusy(true);
    const err = await onSave({ name: name.trim(), capacity: cap, access, status: locked ? 'locked' : 'open', ...(access === 'password' && password ? { password } : {}) });
    setBusy(false);
    setError(err);
    if (!err) onClose();
  };

  return (
    <Sheet scroll visible={visible} title={t('common.shared.roomSettings')} onClose={onClose}>
      <View style={styles.gap}>
        <Text tone="muted">
          {t('multiplayer.roomSettingsSheet.people', { count: room.members, members: room.members, capacity: room.capacity })} · {isHost ? t('multiplayer.roomSettingsSheet.youAreHost') : t('multiplayer.roomSettingsSheet.onlyHostCanChange')}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Text style={{ flex: 1 }}>{t('multiplayer.perfOverlay.toggle')}</Text>
          <Toggle value={perf.on} onValueChange={perf.toggle} accessibilityLabel={t('multiplayer.perfOverlay.toggle')} />
        </View>
        {isHost ? (
          <>
            <TextField label={t('common.shared.roomName')} value={name} onChangeText={setName} maxLength={60} />
            <TextField label={t('multiplayer.roomSettingsSheet.capacity2200')} value={capacity} onChangeText={setCapacity} keyboardType="number-pad" />
            <View style={styles.row}>
              {ACCESS.map((a) => (
                <Chip key={a.id} label={a.label} selected={access === a.id} onPress={() => setAccess(a.id)} />
              ))}
            </View>
            {access === 'password' ? <TextField label={t('common.shared.password')} value={password} onChangeText={setPassword} secure placeholder={room.access === 'password' ? t('multiplayer.roomSettingsSheet.leaveEmptyKeepCurrentOne') : ''} /> : null}
            <View style={styles.row}>
              <Chip label={locked ? t('multiplayer.roomSettingsSheet.lockedNobodyNewJoin') : t('multiplayer.roomSettingsSheet.openJoin')} selected={locked} onPress={() => setLocked((v) => !v)} />
            </View>
            {error ? <Text tone="danger">{error}</Text> : null}
            <Button label={t('multiplayer.roomSettingsSheet.saveSettings')} loading={busy} onPress={() => void save()} />
            <Button
              label={t('multiplayer.roomSettingsSheet.closeRoomEveryone')}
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
          <Chip label={t('multiplayer.roomSettingsSheet.microphoneAvailable')} selected={false} onPress={() => undefined} />
          <Chip label={t('multiplayer.roomSettingsSheet.cameraAvailable')} selected={false} onPress={() => undefined} />
        </View>
        <Text variant="caption" tone="muted">
          {unavailableMedia.capabilities.reason}
        </Text>
        <Button label={t('common.shared.leaveRoom')} variant={isHost ? 'ghost' : 'secondary'} icon="exit-outline" onPress={onLeave} />
      </View>
    </Sheet>
  );
}
