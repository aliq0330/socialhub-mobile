import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { newId } from '@/shared/utils/id';
import { Button, Coins, Icon, Notice, Text } from '@/shared/components';

import { countdown, phaseOf, type RoomClock } from '../engine/roomClock';
import { hoursPrice, useRoomPrices, useWorldContext } from '../hooks';

import { Sheet } from './Sheet';

const HOURS = [1, 2, 3] as const;

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, gap: 8 },
  tile: { flex: 1, alignItems: 'center' as const, gap: 6, paddingVertical: 14, paddingHorizontal: 6, borderRadius: 22, borderWidth: 2, borderColor: t.colors.surface, backgroundColor: t.colors.surface },
  chosen: { borderColor: t.colors.primaryInk, backgroundColor: t.colors.surfaceSecondary },
  wallet: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 12, paddingHorizontal: 4 },
  chip: { flexDirection: 'row' as const, alignItems: 'center' as const, alignSelf: 'center' as const, gap: 8, minHeight: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: t.colors.hud },
  time: { color: t.colors.onHud, fontVariant: ['tabular-nums' as const] },
  body: { gap: 14, paddingBottom: 8 },
});

/** One, two or three hours, each with its price. */
export function HoursPicker({ hours, onChange, prices, max = 3 }: { hours: number; onChange: (h: number) => void; prices: Record<string, number>; max?: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {HOURS.filter((h) => h <= max).map((h) => {
        const price = hoursPrice(prices, h) ?? 0;
        return (
          <Pressable key={h} onPress={() => onChange(h)} accessibilityRole="radio" accessibilityState={{ checked: h === hours }} accessibilityLabel={`${t('multiplayer.roomTime.hours', { count: h })}, ${t('multiplayer.roomTime.coins', { count: price })}`} style={[styles.tile, h === hours && styles.chosen]}>
            <Text variant="bodyStrong">{t('multiplayer.roomTime.hours', { count: h })}</Text>
            <Coins value={price} size={15} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** How many coins I have, and the way to more when they are not enough. */
export function WalletLine({ balance, price }: { balance: number; price: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const short = price - balance;
  return (
    <>
      <View style={styles.wallet}>
        <Text variant="caption" tone="secondary">{t('multiplayer.roomTime.yourCoins')}</Text>
        <Coins value={balance} size={15} />
      </View>
      {short > 0 ? (
        <View style={{ gap: 10 }}>
          <Notice tone="warning" message={t('multiplayer.roomTime.missing', { count: short })} />
          <Button label={t('multiplayer.roomTime.earn')} variant="secondary" compact icon="gift" onPress={() => router.push(ROUTES.rewards)} />
        </View>
      ) : null}
    </>
  );
}

/** What the clock of the room says over the view: only when it matters (the last ten minutes, the last match, the last three minutes). */
export function RoomClockChip({ clock, now, onPress }: { clock: RoomClock | null; now: number; onPress?: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const phase = phaseOf(clock, now);
  if (!clock || phase === 'none' || phase === 'running') return null;
  const text =
    phase === 'soon' ? t('multiplayer.roomTime.soon', { time: countdown(clock.expiresAt! - now) })
    : phase === 'overtime' ? t('multiplayer.roomTime.lastMatch')
    : t('multiplayer.roomTime.closing', { time: countdown(clock.closingAt! - now) });
  return (
    <Pressable style={styles.chip} onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : 'text'} accessibilityLabel={onPress ? `${text}. ${t('multiplayer.roomTime.extend')}` : text}>
      <Icon name="clock" size={16} color={phase === 'closing' ? colors.danger : colors.warning} />
      <Text variant="captionStrong" style={styles.time}>{text}</Text>
      {onPress ? <Icon name="plus" size={16} color={colors.onHud} /> : null}
    </Pressable>
  );
}

/** The owner buys more time while everybody stays where they are. */
export function RoomTimeSheet({ visible, roomId, clock, now, onClose, onExtended }: { visible: boolean; roomId: string; clock: RoomClock | null; now: number; onClose: () => void; onExtended: (clock: RoomClock) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { services } = useWorldContext();
  const client = useQueryClient();
  const { prices, balance } = useRoomPrices(visible);
  const [hours, setHours] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One id until it has worked: pressing again after a lost answer is not paid twice.
  const request = useRef<string | null>(null);
  const price = hoursPrice(prices, hours) ?? 0;
  const pay = async () => {
    setBusy(true);
    setError(null);
    request.current ??= newId();
    const r = await services.rooms.extendRoom(roomId, hours, request.current, price);
    setBusy(false);
    if (!r.ok) {
      if (r.code !== 'network') request.current = null;
      if (r.code === 'price_changed') void client.invalidateQueries({ queryKey: ['world', services.mode, 'prices'] });
      return setError(r.message);
    }
    request.current = null;
    void client.invalidateQueries({ queryKey: ['economy'] });
    onExtended(r.value);
    onClose();
  };
  return (
    <Sheet scroll visible={visible} title={t('multiplayer.roomTime.extend')} onClose={onClose}>
      <View style={styles.body}>
        <Text tone="secondary">{clock?.expiresAt ? t('multiplayer.roomTime.left', { time: countdown(clock.expiresAt - now) }) : ''}</Text>
        {prices ? <HoursPicker hours={hours} onChange={(h) => { request.current = null; setHours(h); }} prices={prices} /> : null}
        <WalletLine balance={balance} price={price} />
        {error ? <Notice tone="error" message={error} /> : null}
        <Button label={t('multiplayer.roomTime.extendFor', { count: price })} loading={busy} disabled={!prices || balance < price} onPress={() => void pay()} />
      </View>
    </Sheet>
  );
}
