import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useCurrentUserId } from '@/features/account/public';

import { ROUTES } from '@/core/config';
import { formatDate, formatTime, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useMyCommunities } from '@/features/communities';
import { useOpenVenueTypes, useVenueTypes } from '@/features/venues';
import { ActionMenu, Button, Chip, EmptyState, Icon, Notice, Photo, PickerField, Screen, SectionHeader, Segmented, Sheet, Text, TextField } from '@/shared/components';
import { PHOTO_SIDE, preparePhoto } from '@/shared/media';

import { DateTimeField } from '../components/DateTimeField';
import { displayCategory, draftPatch, normalizeTags, validateDraft } from '../engine/rules';
import { deviceTimeZone } from '../engine/time';
import { EVENT_ACCESS, EVENT_CATEGORIES, JOIN_MODES, type EventDraft, type EventItem } from '../engine/types';
import { useEvent, useEventAction } from '../hooks/eventQueries';
import { ACCESS_LABEL, CATEGORY_LABEL, ISSUE_LABEL, JOIN_MODE_LABEL } from '../labels';
import { eventsService } from '../services';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  pair: { flexDirection: 'row' as const, gap: 10 },
  cover: { height: 130, borderRadius: 24, borderWidth: 1.5, borderStyle: 'dashed' as const, borderColor: t.colors.border, backgroundColor: t.colors.surface, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 8, overflow: 'hidden' as const },
  coverFilled: { borderStyle: 'solid' as const },
  coverImage: { position: 'absolute' as const, width: '100%' as const, height: '100%' as const },
});
const COVER_MAX_BYTES = 8 * 1024 * 1024;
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
  const openVenues = useOpenVenueTypes();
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
  const [cover, setCover] = useState<{ uri: string; mimeType: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [sheet, setSheet] = useState<'date' | 'time' | 'venue' | 'category' | null>(null);
  const me = useCurrentUserId();
  const { colors } = useTheme();

  const myCommunities = communities.data ?? [];
  const durations = DURATIONS.includes(start.duration) || !editing ? DURATIONS : [start.duration, ...DURATIONS];
  const venueName = venues.find((v) => v.definition.id === venueId)?.definition.name ?? venueId;
  const coverShown = cover?.uri ?? start.draft.coverImage;

  const chooseCover = async () => {
    setError(null);
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [16, 9], quality: 0.8, exif: false });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    const { uri, mime: mimeType, size } = await preparePhoto({ uri: asset.uri, mime: asset.mimeType ?? (/\.png($|\?)/i.test(asset.uri) ? 'image/png' : 'image/jpeg'), size: asset.fileSize ?? 0, width: asset.width, height: asset.height }, PHOTO_SIDE.cover);
    if (size > COVER_MAX_BYTES || !['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) return setError(t('events.form.coverInvalid'));
    setCover({ uri, mimeType });
  };

  const build = (): EventDraft => ({
    title, description: description.trim(), category, venueId, startsAt, endsAt: new Date(startsAt.getTime() + duration * 60_000), timezone: start.draft.timezone,
    maxParticipants: Number.parseInt(max, 10), access, joinMode, rules, tags: normalizeTags(tagsText), coverImage: start.draft.coverImage, communityId: access === 'community' ? communityId : null,
  });

  const submit = async (asDraft: boolean) => {
    setError(null);
    const draft = build();
    const issues = validateDraft(draft, Date.now(), { editing });
    if (issues.length > 0) return setError(ISSUE_LABEL[issues[0]!]);
    setSaving(true);
    try {
      if (cover && me) {
        const uploaded = await eventsService.uploadCover(me, cover);
        if (!uploaded.ok) return setError(t('events.form.coverFailed'));
        draft.coverImage = uploaded.value;
      }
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
    } finally {
      setSaving(false);
    }
  };

  const durationLabel = (m: number) => (m % 60 === 0 ? t('events.form.durationHours', { count: m / 60 }) : t('events.form.durationMinutes', { count: m }));
  const busy = saving || action.isPending;

  return (
    <Screen
      gap={12}
      footer={<Button label={editing ? t('events.form.save') : t('events.form.create')} loading={busy} onPress={() => void submit(false)} />}
    >
      {locked ? <Notice tone="info" message={t('events.form.lockedNotice')} /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={coverShown ? t('events.form.changeCover') : t('events.form.cover')} onPress={() => void chooseCover()} style={[styles.cover, coverShown ? styles.coverFilled : null]}>
        {coverShown ? (
          <Photo source={{ uri: coverShown }} style={styles.coverImage} />
        ) : (
          <>
            <Icon name="image" size={26} color={colors.textSecondary} />
            <Text variant="caption" tone="secondary">
              {t('events.form.cover')}
            </Text>
          </>
        )}
      </Pressable>
      <TextField label={t('events.form.title')} icon="pencil" value={title} onChangeText={setTitle} maxLength={80} editable={!locked} />
      {!locked ? (
        <View style={styles.pair}>
          <PickerField flex label={t('events.form.date')} icon="calendar" value={formatDate(startsAt, 'dayMonth')} onPress={() => setSheet('date')} />
          <PickerField flex label={t('events.form.hour')} value={formatTime(startsAt)} onPress={() => setSheet('time')} />
        </View>
      ) : null}
      {!editing ? <PickerField label={t('events.form.place')} icon="pin" chevron value={venueName} onPress={() => setSheet('venue')} /> : null}
      <TextField label={t('events.form.description')} value={description} onChangeText={setDescription} maxLength={500} multiline />
      {!locked ? (
        <>
          <SectionHeader flush title={t('events.form.visibility')} />
          <Segmented
            accessibilityLabel={t('events.form.visibility')}
            value={access}
            onChange={setAccess}
            options={[
              { value: 'public', label: t('events.form.everyone') },
              { value: 'friends', label: t('common.shared.friends') },
              { value: 'invite', label: t('events.form.invited') },
              ...(myCommunities.length > 0 || access === 'community' ? [{ value: 'community' as const, label: t('events.form.community') }] : []),
            ]}
          />
          {access === 'community' ? (
            <View style={styles.row}>
              {myCommunities.map((c) => <Chip key={c.id} label={c.name} selected={communityId === c.id} onPress={() => setCommunityId(c.id)} />)}
            </View>
          ) : null}
        </>
      ) : null}

      <SectionHeader flush title={t('events.form.more')} />
      <PickerField label={t('events.form.category')} chevron value={CATEGORY_LABEL[category]} onPress={() => setSheet('category')} />
      {!locked ? (
        <>
          <Text variant="caption" tone="secondary">{t('events.form.lasts')}</Text>
          <View style={styles.row}>
            {durations.map((m) => <Chip key={m} label={durationLabel(m)} selected={duration === m} onPress={() => setDuration(m)} />)}
          </View>
          <TextField label={t('events.form.capacity')} value={max} onChangeText={setMax} keyboardType="number-pad" maxLength={3} />
          <Text variant="caption" tone="secondary">{t('events.form.howToJoin')}</Text>
          <View style={styles.row}>
            {JOIN_MODES.map((m) => <Chip key={m} label={JOIN_MODE_LABEL[m]} selected={joinMode === m} onPress={() => setJoinMode(m)} />)}
          </View>
          <Text variant="caption" tone="secondary">{t('events.form.timezoneNote', { zone: start.draft.timezone })}</Text>
        </>
      ) : null}
      <TextField label={t('events.form.rules')} value={rules} onChangeText={setRules} maxLength={1000} multiline />
      <TextField label={t('events.form.tags')} value={tagsText} onChangeText={setTagsText} autoCapitalize="none" />
      {error ? <Notice tone="error" title={t('events.form.couldNotSave')} message={error} /> : null}
      {!editing ? <Button label={t('events.form.saveDraft')} variant="ghost" disabled={busy} onPress={() => void submit(true)} /> : null}

      <Sheet scroll visible={sheet === 'date' || sheet === 'time'} title={sheet === 'date' ? t('events.form.date') : t('events.form.hour')} onClose={() => setSheet(null)}>
        <DateTimeField part={sheet === 'time' ? 'time' : 'date'} value={startsAt} onChange={setStartsAt} />
        <Button label={t('events.form.done')} onPress={() => setSheet(null)} />
      </Sheet>
      <ActionMenu
        visible={sheet === 'venue'}
        title={t('events.form.place')}
        onClose={() => setSheet(null)}
        actions={openVenues.map((v) => ({ key: v.definition.id, label: v.definition.name, selected: venueId === v.definition.id, onPress: () => setVenueId(v.definition.id) }))}
      />
      <ActionMenu
        visible={sheet === 'category'}
        title={t('events.form.category')}
        onClose={() => setSheet(null)}
        actions={EVENT_CATEGORIES.map((c) => ({ key: c, label: CATEGORY_LABEL[c], selected: category === c, onPress: () => setCategory(c) }))}
      />
    </Screen>
  );
}
