import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useStyles, type Theme } from '@/core/theme';
import { useVenueTypes } from '@/features/venues';
import { Button, Chip, Notice, Screen, Text, TextField } from '@/shared/components';

import { EVENT_KINDS, type WorldEventKind } from '../engine/worldEvents';
import { useWorldContext } from '../hooks';
import { translate, useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({ gap: { gap: t.spacing.lg }, row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm } });
const STARTS: ReadonlyArray<{ label: string; minutes: number }> = [
  { get label() { return translate('multiplayer.eventNewScreen.text15Min'); }, minutes: 15 },
  { get label() { return translate('multiplayer.eventNewScreen.text1Hour'); }, minutes: 60 },
  { get label() { return translate('multiplayer.eventNewScreen.text3Hours'); }, minutes: 180 },
  { get label() { return translate('common.time.tomorrow'); }, minutes: 24 * 60 },
];
const DURATIONS: ReadonlyArray<{ label: string; minutes: number }> = [
  { get label() { return translate('multiplayer.eventNewScreen.text1H'); }, minutes: 60 },
  { get label() { return translate('multiplayer.eventNewScreen.text2H'); }, minutes: 120 },
  { get label() { return translate('multiplayer.eventNewScreen.text4H'); }, minutes: 240 },
];

/** Create an event (wedding, concert, party, movie, court session, tournament, meetup, private). */
export function EventNewScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { services } = useWorldContext();
  const venues = useVenueTypes();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<WorldEventKind>('party');
  const [venueId, setVenueId] = useState('nightclub');
  const [start, setStart] = useState(60);
  const [duration, setDuration] = useState(120);
  const [max, setMax] = useState('30');
  const [access, setAccess] = useState<'public' | 'friends' | 'invite'>('public');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const maxParticipants = Number.parseInt(max, 10);
    if (title.trim().length < 1) return setError(t('multiplayer.eventNewScreen.giveEventTitle'));
    if (!Number.isInteger(maxParticipants) || maxParticipants < 2 || maxParticipants > 200) return setError(t('multiplayer.eventNewScreen.participantsMustBetween2200'));
    setBusy(true);
    setError(null);
    const startsAt = new Date(Date.now() + start * 60_000);
    const r = await services.events.create({ title: title.trim(), description: description.trim(), kind, venueId, startsAt, endsAt: new Date(startsAt.getTime() + duration * 60_000), maxParticipants, access });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    router.replace(ROUTES.worldEvent(r.value.id));
  };

  return (
    <Screen>
      <View style={styles.gap}>
        <TextField label={t('multiplayer.eventNewScreen.title')} value={title} onChangeText={setTitle} maxLength={80} />
        <TextField label={t('multiplayer.eventNewScreen.descriptionOptional')} value={description} onChangeText={setDescription} maxLength={500} />
        <Text variant="bodyStrong">{t('multiplayer.eventNewScreen.type')}</Text>
        <View style={styles.row}>
          {EVENT_KINDS.map((k) => (
            <Chip key={k.id} label={`${k.icon} ${k.label}`} selected={kind === k.id} onPress={() => setKind(k.id)} />
          ))}
        </View>
        <Text variant="bodyStrong">{t('common.shared.place')}</Text>
        <View style={styles.row}>
          {venues.map((v) => (
            <Chip key={v.definition.id} label={v.definition.name} selected={venueId === v.definition.id} onPress={() => setVenueId(v.definition.id)} />
          ))}
        </View>
        <Text variant="bodyStrong">{t('multiplayer.eventNewScreen.starts')}</Text>
        <View style={styles.row}>
          {STARTS.map((s) => (
            <Chip key={s.label} label={s.label} selected={start === s.minutes} onPress={() => setStart(s.minutes)} />
          ))}
        </View>
        <Text variant="bodyStrong">{t('multiplayer.eventNewScreen.lasts')}</Text>
        <View style={styles.row}>
          {DURATIONS.map((d) => (
            <Chip key={d.label} label={d.label} selected={duration === d.minutes} onPress={() => setDuration(d.minutes)} />
          ))}
        </View>
        <TextField label={t('multiplayer.eventNewScreen.participantLimit2200')} value={max} onChangeText={setMax} keyboardType="number-pad" />
        <Text variant="bodyStrong">{t('multiplayer.eventNewScreen.whoSee')}</Text>
        <View style={styles.row}>
          {(['public', 'friends', 'invite'] as const).map((a) => (
            <Chip key={a} label={a === 'public' ? t('common.shared.public') : a === 'friends' ? t('common.shared.friends') : t('common.shared.inviteOnly')} selected={access === a} onPress={() => setAccess(a)} />
          ))}
        </View>
        {error ? <Notice tone="error" title={t('multiplayer.eventNewScreen.couldCreateEvent')} message={error} /> : null}
        <Button label={t('multiplayer.eventNewScreen.createEvent')} loading={busy} onPress={() => void submit()} />
      </View>
    </Screen>
  );
}
