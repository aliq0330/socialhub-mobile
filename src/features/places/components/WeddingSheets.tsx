import { useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { formatDate, formatTime, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { useRoomPrices } from '@/features/world';
import { Avatar, Button, Check, Chip, Coins, HorizontalList, ListGroup, ListRow, Notice, SectionHeader, Segmented, Sheet, Text } from '@/shared/components';
import { newId } from '@/shared/utils/id';

import { RINGS, weddingTimes, type Candidate, type Person, type RingId, type WeddingAccess, type WeddingHome } from '../engine/wedding';
import type { useWeddingAction } from '../hooks/useWeddingHome';
import { weddings } from '../services/placesService';

import { RingArt } from './WeddingArt';

const createStyles = (t: Theme) => ({
  rings: { flexDirection: 'row' as const, gap: 10 },
  ring: { flex: 1, alignItems: 'center' as const, gap: 6, paddingVertical: 14, paddingHorizontal: 6, borderRadius: t.radius.xl, borderWidth: 2, borderColor: t.colors.surface, backgroundColor: t.colors.surface },
  chosen: { borderColor: t.colors.primaryInk },
  line: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, paddingHorizontal: 4 },
  center: { textAlign: 'center' as const },
});
type Action = ReturnType<typeof useWeddingAction>;

function Wallet({ balance, price }: { balance: number; price: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  return (
    <>
      <View style={styles.line}>
        <Text variant="caption" tone="secondary">{t('multiplayer.roomTime.yourCoins')}</Text>
        <Coins value={balance} size={15} />
      </View>
      {price > balance ? <Notice tone="warning" message={t('multiplayer.roomTime.missing', { count: price - balance })} /> : null}
    </>
  );
}

/** Which ring, and the question. */
export function ProposeSheet({ to, action, onClose, onAsked }: { to: Person | null; action: Action; onClose: () => void; onAsked: (p: Person) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { prices, balance } = useRoomPrices(to !== null);
  const [ring, setRing] = useState<RingId>('ring_gold');
  const request = useRef<string | null>(null);
  const price = prices?.[ring] ?? 0;
  const ask = async () => {
    if (!to) return;
    request.current ??= newId();
    const r = await action.run('propose', () => weddings.propose(to.id, ring, request.current!, price));
    if ('value' in r || r.code !== 'network') request.current = null;
    if ('value' in r) onAsked(to);
  };
  return (
    <Sheet scroll visible={to !== null} title={t('places.wedding.proposeTo', { name: to?.name ?? '' })} onClose={onClose}>
      <View style={styles.rings} accessibilityRole="radiogroup">
        {RINGS.map((id) => (
          <Pressable key={id} style={[styles.ring, id === ring && styles.chosen]} onPress={() => { request.current = null; setRing(id); }} accessibilityRole="radio" accessibilityState={{ checked: id === ring }} accessibilityLabel={`${t(`places.wedding.rings.${id}`)}, ${prices?.[id] ?? ''}`}>
            <RingArt id={id} size={64} />
            <Text variant="captionStrong" style={styles.center}>{t(`places.wedding.rings.${id}`)}</Text>
            <Coins value={prices?.[id] ?? 0} size={14} />
          </Pressable>
        ))}
      </View>
      <Text variant="caption" tone="secondary">{t('places.wedding.ringBack')}</Text>
      <Wallet balance={balance} price={price} />
      {action.error ? <Notice tone="error" message={action.error} /> : null}
      <Button icon="heart" label={t('places.wedding.kneel')} loading={action.busy === 'propose'} disabled={!prices || balance < price} onPress={() => void ask()} />
    </Sheet>
  );
}

/** The day, the hour, two witnesses, the guests, who else may come. */
export function PlanSheet({ home, friends, visible, action, onClose }: { home: WeddingHome; friends: readonly Candidate[]; visible: boolean; action: Action; onClose: () => void }) {
  const t = useT();
  const { prices, balance } = useRoomPrices(visible);
  const old = home.wedding?.status === 'planned' ? home.wedding : null;
  const people = friends.map((f) => f.person).filter((p) => p.id !== home.couple?.partner.id);
  const [day, setDay] = useState(0);
  /** Null: right now. */
  const [time, setTime] = useState<number | null>(null);
  // a witness of my partner's may be nobody I know: they stay unless I choose others
  const known = [...people, ...(old?.witnesses.filter((w): w is Person => !!w && !people.some((p) => p.id === w.id)) ?? [])];
  const [witnesses, setWitnesses] = useState<string[]>(() => old?.witnesses.flatMap((w) => (w ? [w.id] : [])) ?? []);
  const [guests, setGuests] = useState<string[]>(() => old?.guests ?? []);
  const [access, setAccess] = useState<WeddingAccess>(old?.access ?? 'friends');
  const request = useRef<string | null>(null);
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d; }), []);
  const times = weddingTimes(day, Date.now());
  const price = old ? 0 : (prices?.wedding_hall ?? 0);
  const toggle = (list: string[], id: string, max: number) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id].slice(-max));
  const at = day === 0 && time === null ? new Date() : new Date(time ?? times[0]?.getTime() ?? Date.now());
  const save = async () => {
    request.current ??= newId();
    const r = await action.run('plan', () => weddings.plan({ starts: at, witnessA: witnesses[0]!, witnessB: witnesses[1]!, access, invited: guests.filter((g) => !witnesses.includes(g)) }, request.current!, prices?.wedding_hall ?? 0));
    if ('value' in r || r.code !== 'network') request.current = null;
    if ('value' in r) onClose();
  };
  return (
    <Sheet scroll visible={visible} title={t('places.wedding.date')} onClose={onClose}>
      <SectionHeader flush title={t('places.wedding.day')} />
      <HorizontalList data={days} keyExtractor={(d) => d.toDateString()} renderItem={(d) => {
        const i = days.indexOf(d);
        return <Chip label={i === 0 ? t('places.wedding.today') : i === 1 ? t('places.wedding.tomorrow') : formatDate(d, 'dayMonth')} selected={i === day} onPress={() => { setDay(i); setTime(null); }} />;
      }} />
      <SectionHeader flush title={t('places.wedding.time')} />
      <HorizontalList data={[...(day === 0 ? [null] : []), ...times]} keyExtractor={(d) => (d ? d.toISOString() : 'now')} renderItem={(d) => (
        <Chip label={d ? formatTime(d) : t('places.wedding.now')} selected={d === null ? time === null : time === d.getTime() || (day > 0 && time === null && d === times[0])} onPress={() => setTime(d ? d.getTime() : null)} />
      )} />
      <SectionHeader flush title={t('places.wedding.witnesses')} />
      <Text variant="caption" tone="secondary">{t('places.wedding.witnessesHint')}</Text>
      <ListGroup>
        {known.map((p) => (
          <ListRow key={p.id} leading={<Avatar name={p.name} uri={p.avatarUrl} userId={p.id} size={40} />} title={p.name} chevron={false} onPress={() => setWitnesses(toggle(witnesses, p.id, 2))} trailing={<Check checked={witnesses.includes(p.id)} />} />
        ))}
      </ListGroup>
      {people.length > 2 ? (
        <>
          <SectionHeader flush title={t('places.wedding.guests')} />
          <Text variant="caption" tone="secondary">{t('places.wedding.guestsHint')}</Text>
          <ListGroup>
            {people.filter((p) => !witnesses.includes(p.id)).map((p) => (
              <ListRow key={p.id} leading={<Avatar name={p.name} uri={p.avatarUrl} userId={p.id} size={40} />} title={p.name} chevron={false} onPress={() => setGuests(toggle(guests, p.id, 60))} trailing={<Check checked={guests.includes(p.id)} />} />
            ))}
          </ListGroup>
        </>
      ) : null}
      <SectionHeader flush title={t('places.wedding.access.title')} />
      <Segmented value={access} onChange={setAccess} options={(['invite', 'friends', 'public'] as const).map((id) => ({ value: id, label: t(`places.wedding.access.${id}`) }))} />
      {old ? null : <Wallet balance={balance} price={price} />}
      {action.error ? <Notice tone="error" message={action.error} /> : null}
      <Button label={old ? t('places.wedding.save') : `${t('places.wedding.book')} · ${price}`} loading={action.busy === 'plan'} disabled={witnesses.length !== 2 || !prices || balance < price} onPress={() => void save()} />
    </Sheet>
  );
}
