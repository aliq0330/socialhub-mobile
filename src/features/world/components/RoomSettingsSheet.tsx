import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { translate, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, ListGroup, ListRow, Notice, SectionHeader, Segmented, Text, TextField, Toggle } from '@/shared/components';
import { newId } from '@/shared/utils/id';
import { useSettingsStore } from '@/store/settingsStore';

import type { RoomSummary } from '../engine/ports';
import { SEAT_CHOICES, type RoomSeats } from '../engine/seats';
import { useRoomPrices, useWorldContext } from '../hooks';
import type { RoomRules, RoomSettingsInput } from '../services/types';

import { WalletLine } from './RoomTime';
import { Sheet } from './Sheet';

const createStyles = (t: Theme) => ({ gap: { gap: t.spacing.md } });

const ACCESS: readonly { value: RoomSummary['access']; label: string }[] = [
  { value: 'public', get label() { return translate('common.shared.public'); } },
  { value: 'friends', get label() { return translate('common.shared.friends'); } },
  { value: 'invite', get label() { return translate('multiplayer.roomsListScreen.invited'); } },
  { value: 'password', get label() { return translate('multiplayer.roomsListScreen.password'); } },
];

interface Props {
  visible: boolean;
  room: RoomSummary;
  isHost: boolean;
  /** The talking seats and spectators; null: this place has none. */
  seats: RoomSeats | null;
  /** The number of seats is fixed here (a wedding). */
  fixedSeats: boolean;
  /** Frame-rate overlay switch (diagnostics). */
  perf: { on: boolean; toggle: () => void };
  /** Opens the choice of the graphics quality, for this phone only. */
  onGraphics: () => void;
  onClose: () => void;
  /** Saves; the answer is what went wrong. */
  onSave: (input: RoomSettingsInput) => Promise<string | null>;
  onRules: (rules: RoomRules) => Promise<string | null>;
  onCloseRoom: () => Promise<string | null>;
  onLeave: () => void;
}

/** Room settings. Everyone can leave; the owner names the room, says who may enter, talk and watch, or closes it. Seats and spectators change at once. */
export function RoomSettingsSheet({ visible, room, isHost, seats, fixedSeats, perf, onGraphics, onClose, onSave, onRules, onCloseRoom, onLeave }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { services } = useWorldContext();
  const quality = useSettingsStore((s) => s.graphicsQuality);
  const client = useQueryClient();
  const { prices, balance } = useRoomPrices(visible && isHost);
  const [name, setName] = useState(room.name);
  const [access, setAccess] = useState<RoomSummary['access']>(room.access);
  const [password, setPassword] = useState('');
  const [locked, setLocked] = useState(room.status === 'locked');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const request = useRef<string | null>(null);

  const newPassword = access === 'password' && password.length > 0;
  // Coins are asked once for a room: whoever paid changes the password as they like.
  const price = access === 'password' && room.access !== 'password' && room.kind === 'private' ? (prices?.room_password ?? null) : null;

  const save = async () => {
    if (access === 'password' && (room.access !== 'password' || newPassword) && password.length < 4) return setError(t('multiplayer.createRoomScreen.passwordTooShort'));
    setBusy(true);
    setError(null);
    let problem: string | null = null;
    if (newPassword && services.seats) {
      request.current ??= newId();
      const r = await services.seats.setPassword(room.id, password, request.current, price ?? 0);
      if (r.ok || r.code !== 'network') request.current = null;
      if (r.ok && price !== null) void client.invalidateQueries({ queryKey: ['economy'] });
      problem = r.ok ? null : r.message;
    }
    problem ??= await onSave({ name: name.trim(), access, status: locked ? 'locked' : 'open', ...(newPassword && !services.seats ? { password } : {}) });
    setBusy(false);
    setError(problem);
    if (!problem) {
      setPassword('');
      onClose();
    }
  };
  const rule = (rules: RoomRules) => void onRules(rules).then(setError);

  return (
    <Sheet scroll visible={visible} title={t('common.shared.roomSettings')} onClose={onClose}>
      <View style={styles.gap}>
        {error ? <Notice tone="error" message={error} /> : null}
        {isHost ? (
          <>
            {seats && seats.seats > 0 ? (
              <>
                <SectionHeader flush title={t('multiplayer.roomSettingsSheet.talking')} />
                {fixedSeats ? null : (
                  <>
                    <Segmented accessibilityLabel={t('multiplayer.seats.count')} value={String(seats.seats)} onChange={(v) => rule({ seats: Number(v) })} options={SEAT_CHOICES.map((n) => ({ value: String(n), label: String(n) }))} />
                    <Text variant="caption" tone="secondary">{t('multiplayer.seats.countHint')}</Text>
                  </>
                )}
                <ListGroup>
                  <ListRow icon="mic" title={t('multiplayer.seats.freeToggle')} subtitle={t(seats.free ? 'multiplayer.seats.freeOn' : 'multiplayer.seats.freeOff')} trailing={<Toggle value={seats.free} onValueChange={(v) => rule({ seatFree: v })} accessibilityLabel={t('multiplayer.seats.freeToggle')} />} />
                  <ListRow icon="mic-off" title={t('multiplayer.seats.hush')} trailing={<Toggle value={seats.hush} onValueChange={(v) => rule({ hush: v })} accessibilityLabel={t('multiplayer.seats.hush')} />} />
                </ListGroup>
              </>
            ) : null}
            {seats && seats.watch.max > 0 ? (
              <>
                <SectionHeader flush title={t('multiplayer.roomSettingsSheet.spectators')} />
                <ListGroup>
                  <ListRow icon="eye" title={t('multiplayer.watch.allow')} subtitle={t('multiplayer.watch.allowHint')} trailing={<Toggle value={seats.watch.on} onValueChange={(v) => rule({ watch: v })} accessibilityLabel={t('multiplayer.watch.allow')} />} />
                  {seats.watch.on ? <ListRow icon="chatbubble-ellipses-outline" title={t('multiplayer.watch.chat')} trailing={<Toggle value={seats.watch.chat} onValueChange={(v) => rule({ watchChat: v })} accessibilityLabel={t('multiplayer.watch.chat')} />} /> : null}
                </ListGroup>
              </>
            ) : null}
            <SectionHeader flush title={t('multiplayer.roomSettingsSheet.entry')} />
            <TextField label={t('common.shared.roomName')} value={name} onChangeText={setName} maxLength={60} />
            <Segmented accessibilityLabel={t('multiplayer.createRoomScreen.whoJoin')} value={access} onChange={setAccess} options={ACCESS} />
            {access === 'password' ? <TextField label={t('common.shared.password')} value={password} onChangeText={setPassword} secure placeholder={room.access === 'password' ? t('multiplayer.roomSettingsSheet.leaveEmptyKeepCurrentOne') : ''} /> : null}
            {price ? <WalletLine balance={balance} price={price} /> : null}
            <ListGroup>
              <ListRow icon="lock" title={t('multiplayer.roomSettingsSheet.lockedNobodyNewJoin')} trailing={<Toggle value={locked} onValueChange={setLocked} accessibilityLabel={t('multiplayer.roomSettingsSheet.lockedNobodyNewJoin')} />} />
            </ListGroup>
            <Button label={price ? t('multiplayer.roomSettingsSheet.passwordCosts', { count: price }) : t('multiplayer.roomSettingsSheet.saveSettings')} loading={busy} disabled={price !== null && balance < price} onPress={() => void save()} />
            {seats ? <Text variant="caption" tone="secondary">{t('multiplayer.roomSettingsSheet.helpersHint')}</Text> : null}
          </>
        ) : (
          <Text tone="muted">{t('multiplayer.roomSettingsSheet.onlyHostCanChange')}</Text>
        )}
        <ListGroup>
          <ListRow icon="sliders" title={t('multiplayer.quality.title')} value={t(`multiplayer.quality.level.${quality}`)} onPress={onGraphics} />
          <ListRow icon="gear" title={t('multiplayer.perfOverlay.toggle')} trailing={<Toggle value={perf.on} onValueChange={perf.toggle} accessibilityLabel={t('multiplayer.perfOverlay.toggle')} />} />
        </ListGroup>
        {isHost ? (
          <Button
            label={t('multiplayer.roomSettingsSheet.closeRoomEveryone')}
            variant="danger"
            icon="trash-outline"
            onPress={async () => {
              setBusy(true);
              const problem = await onCloseRoom();
              setBusy(false);
              setError(problem);
            }}
          />
        ) : null}
        <Button label={t('common.shared.leaveRoom')} variant={isHost ? 'ghost' : 'secondary'} icon="exit-outline" onPress={onLeave} />
      </View>
    </Sheet>
  );
}
