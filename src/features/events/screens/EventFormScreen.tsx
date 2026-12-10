import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { useMyCommunities } from '@/features/communities';
import { useVenueTypes } from '@/features/venues';
import { Button, Chip, EmptyState, Notice, Screen, Text, TextField } from '@/shared/components';

import { DateTimeField } from '../components/DateTimeField';
import { displayCategory, draftPatch, normalizeTags, validateDraft } from '../engine/rules';
import { deviceTimeZone } from '../engine/time';
import { EVENT_ACCESS, EVENT_CATEGORIES, JOIN_MODES, type EventDraft, type EventItem } from '../engine/types';
import { useEvent, useEventAction } from '../hooks/eventQueries';
import { ACCESS_LABEL, CATEGORY_LABEL, ISSUE_LABEL, JOIN_MODE_LABEL } from '../labels';
import { eventsService } from '../services';

const createStyles = (t: Theme) => ({ gap: { gap: t.spacing.lg }, row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm } });
const DURATIONS = [60, 120, 180, 240, 360];

function defaultStart(): Date {
  const d = new Date(Date.now() + 60 * 60_000);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1, 0);
}

function initialOf(event: EventItem | null): { draft: EventDraft; duration: number } {
  if (!event) {
    const startsAt = defaultStart();
    return { duration: 120, draft: { title: '', description: '', category: 'social', venueId: 'nightclub', startsAt, endsAt: new Date(startsAt.getTime() + 120 * 60_000), timezone: deviceTimeZone(), maxParticipants: 30, access: 'public', joinMode: 'open', rules: '', tags: [], coverImage: null, communityId: null } };
  }
  const startsAt = new Date(event.startsAt);
  const endsAt = new Date(event.endsAt);
  return { duration: Math.round((endsAt.getTime() - startsAt.getTime()) / 60_000), draft: { title: event.title, description: event.description, category: displayCategory(event), venueId: event.venueId, startsAt, endsAt, timezone: event.timezone, maxParticipants: event.maxParticipants, access: event.access, joinMode: event.joinMode, rules: event.rules, tags: event.tags, coverImage: event.coverImage, communityId: event.communityId } };
}

export function EventFormScreen({ eventId }: { eventId?: string }) {
  const t = useT();
  const query = useEvent(eventId ?? '');
  if (eventsService.source === 'unavailable') return <Screen><Notice tone="warning" title={t('events.screen.unavailableTitle')} message={t('events.screen.unavailableMessage')} /></Screen>;
  if (eventId && query.isError) return <Screen><EmptyState icon="calendar-outline" title={t('events.detail.notFoundTitle')} description={t('events.detail.notFoundDescription')} /></Screen>;
  if (eventId && !query.data) return <Screen><Text variant="body" tone="secondary">{t('events.detail.loading')}</Text></Screen>;
  return <EventForm original={eventId ? query.data ?? null : null} />;
}

function EventForm({ original }: { original: EventItem | null }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const venues = useVenueTypes();
  const communities = useMyCommunities();
  const action = useEventAction();
  const start = initialOf(original);
  const editing = original !== null;
  const locked = editing && original.status !== 'draft' && original.status !== 'scheduled' && original.status !== 'preparing';

  const [title, setTitle] = useState(start.draft.title);
  const [description, setDescription] = useState(start.draft.description);
  const [category, setCategory] = useState(start.draft.category);
  const [venueId, setVenueId] = useState(start.draft.venueId);
  const [startsAt, setStartsAt] = useState(start.draft.startsAt);
  const [duration, setDuration] = useState(start.duration);
  const [max, setMax] = useState(String(start.draft.maxParticipants));
  const [access, setAccess] = useState(start.draft.access);
  const [joinMode, setJoinMode] = useState(start.draft.joinMode);
  const [communityId, setCommunityId] = useState(start.draft.communityId);
  const [rules, setRules] = useState(start.draft.rules);
  const [tagsText, setTagsText] = useState(start.draft.tags.join(', '));
  const [error, setError] = useState<string | null>(null);

  const myCommunities = communities.data ?? [];
  const durations = DURATIONS.includes(start.duration) || !editing ? DURATIONS : [start.duration, ...DURATIONS];

  const build = (): EventDraft => ({
    title, description: description.trim(), category, venueId, startsAt, endsAt: new Date(startsAt.getTime() + duration * 60_000), timezone: start.draft.timezone,
    maxParticipants: Number.parseInt(max, 10), access, joinMode, rules, tags: normalizeTags(tagsText), coverImage: start.draft.coverImage, communityId: access === 'community' ? communityId : null,
  });

  const submit = async (asDraft: boolean) => {
    setError(null);
    const draft = build();
    const issues = validateDraft(draft, Date.now(), { editing });
    if (issues.length > 0) return setError(ISSUE_LABEL[issues[0]!]);
    try {
      if (original) {
        const patch = draftPatch(original, draft);
        if (Object.keys(patch).length > 0) await action.run(() => eventsService.update(original.id, patch));
        router.replace(ROUTES.event(original.id));
      } else {
        const created = await action.run(() => eventsService.create(draft, asDraft));
        router.replace(ROUTES.event(created.id));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t('events.errors.unknown'));
    }
  };

  const durationLabel = (m: number) => (m % 60 === 0 ? t('events.form.durationHours', { count: m / 60 }) : t('events.form.durationMinutes', { count: m }));

  return (
    <Screen>
      <View style={styles.gap}>
        {locked ? <Notice tone="info" message={t('events.form.lockedNotice')} /> : null}
        <TextField label={t('events.form.title')} value={title} onChangeText={setTitle} maxLength={80} editable={!locked} />
        <TextField label={t('events.form.description')} value={description} onChangeText={setDescription} maxLength={500} multiline />
        <Text variant="bodyStrong">{t('events.form.category')}</Text>
        <View style={styles.row}>
          {EVENT_CATEGORIES.map((c) => <Chip key={c} label={CATEGORY_LABEL[c]} selected={category === c} onPress={() => setCategory(c)} />)}
        </View>
        {!editing ? (
          <>
            <Text variant="bodyStrong">{t('events.form.place')}</Text>
            <View style={styles.row}>
              {venues.map((v) => <Chip key={v.definition.id} label={v.definition.name} selected={venueId === v.definition.id} onPress={() => setVenueId(v.definition.id)} />)}
            </View>
          </>
        ) : null}
        {!locked ? (
          <>
            <DateTimeField label={t('events.form.starts')} value={startsAt} onChange={setStartsAt} />
            <Text variant="bodyStrong">{t('events.form.lasts')}</Text>
            <View style={styles.row}>
              {durations.map((m) => <Chip key={m} label={durationLabel(m)} selected={duration === m} onPress={() => setDuration(m)} />)}
            </View>
            <Text variant="caption" tone="secondary">{t('events.form.timezoneNote', { zone: start.draft.timezone })}</Text>
            <TextField label={t('events.form.capacity')} value={max} onChangeText={setMax} keyboardType="number-pad" maxLength={3} />
            <Text variant="bodyStrong">{t('events.form.whoCanSee')}</Text>
            <View style={styles.row}>
              {EVENT_ACCESS.filter((a) => a !== 'community' || myCommunities.length > 0 || access === 'community').map((a) => <Chip key={a} label={ACCESS_LABEL[a]} selected={access === a} onPress={() => setAccess(a)} />)}
            </View>
            {access === 'community' ? (
              <View style={styles.row}>
                {myCommunities.map((c) => <Chip key={c.id} label={c.name} selected={communityId === c.id} onPress={() => setCommunityId(c.id)} />)}
              </View>
            ) : null}
            <Text variant="bodyStrong">{t('events.form.howToJoin')}</Text>
            <View style={styles.row}>
              {JOIN_MODES.map((m) => <Chip key={m} label={JOIN_MODE_LABEL[m]} selected={joinMode === m} onPress={() => setJoinMode(m)} />)}
            </View>
          </>
        ) : null}
        <TextField label={t('events.form.rules')} value={rules} onChangeText={setRules} maxLength={1000} multiline />
        <TextField label={t('events.form.tags')} value={tagsText} onChangeText={setTagsText} autoCapitalize="none" />
        {error ? <Notice tone="error" title={t('events.form.couldNotSave')} message={error} /> : null}
        <Button label={editing ? t('events.form.save') : t('events.form.create')} loading={action.isPending} onPress={() => void submit(false)} />
        {!editing ? <Button label={t('events.form.saveDraft')} variant="secondary" disabled={action.isPending} onPress={() => void submit(true)} /> : null}
      </View>
    </Screen>
  );
}
