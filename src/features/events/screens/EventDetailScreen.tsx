import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCurrentUserId } from '@/features/account/public';
import { ShareSheet } from '@/features/chat/public';
import { ReportButton } from '@/features/moderation';
import { mediaProvider } from '@/features/voice/public';
import { ROUTES } from '@/core/config';
import { isDemoId } from '@/core/demo';
import { formatDate, formatTime, getActiveLanguage, INTL_LOCALES, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { venueCardArt } from '@/core/venueArt';
import { useVenueTypes } from '@/features/venues';
import { Avatar, Badge, Button, Card, EmptyState, FaceStack, Icon, IconButton, ListGroup, ListRow, Notice, Photo, Screen, Text } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { clockDiffers, clockInZone, deviceTimeZone } from '../engine/time';
import { HOST_ACTION_STATUS, canEdit, displayCategory, hostActions, isHost, isStaff, primaryAction, startsIn, type HostAction } from '../engine/rules';
import { useEvent, useEventAction, useEventFaces, useEventReminder } from '../hooks/eventQueries';
import { ACCESS_LABEL, CATEGORY_LABEL, HOST_ACTION_LABEL, JOIN_MODE_LABEL, PRIMARY_ACTION_LABEL, STATUS_LABEL } from '../labels';
import { eventsService } from '../services';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  picture: { position: 'absolute' as const, left: 0, right: 0, top: 0, width: '100%' as const, height: 330 },
  floating: { position: 'absolute' as const, left: 16, right: 16, flexDirection: 'row' as const, justifyContent: 'space-between' as const },
  sheet: { flex: 1, marginTop: 300, borderTopLeftRadius: 30, borderTopRightRadius: 30, overflow: 'hidden' as const, backgroundColor: t.colors.background },
  body: { paddingTop: 20, paddingHorizontal: 16, paddingBottom: 16, gap: 14 },
  pill: { alignSelf: 'flex-start' as const, flexDirection: 'row' as const, gap: 6 },
  going: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, padding: 16, borderRadius: 24, backgroundColor: t.colors.surface },
  badges: { flexDirection: 'row' as const, gap: t.spacing.xs, flexWrap: 'wrap' as const },
  row: { flexDirection: 'row' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const },
  bar: { flexDirection: 'row' as const, gap: 10, paddingTop: 12, paddingHorizontal: 16 },
  bell: { width: 60, height: 60, borderRadius: 30, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surfaceSecondary },
});

export function EventDetailScreen({ eventId }: { eventId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const me = useCurrentUserId();
  const query = useEvent(eventId);
  const action = useEventAction();
  const venues = useVenueTypes();
  const people = useEventFaces(eventId, query.data !== undefined);
  const reminder = useEventReminder(eventId);
  const [sharing, setSharing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const event = query.data;

  if (eventsService.source === 'unavailable') return <Screen><Notice tone="warning" title={t('events.screen.unavailableTitle')} message={t('events.screen.unavailableMessage')} /></Screen>;
  if (query.isError) return <Screen><EmptyState icon="calendar-outline" title={t('events.detail.notFoundTitle')} description={t('events.detail.notFoundDescription')} actionLabel={t('events.detail.retry')} onAction={() => void query.refetch()} /></Screen>;
  if (!event) return <Screen><Text variant="body" tone="secondary">{t('events.detail.loading')}</Text></Screen>;

  const now = Date.now();
  const category = displayCategory(event);
  const host = isHost(event, me);
  const staff = isStaff(event, me);
  const main = primaryAction(event, me, now);
  const locale = INTL_LOCALES[getActiveLanguage()];
  const zoneDiffers = clockDiffers(event.startsAt, event.timezone, deviceTimeZone(), locale);
  const soon = startsIn(event, now);

  const run = async <T,>(fn: () => Promise<{ ok: true; value: T } | { ok: false; error: { message: string } }>, done?: (value: T) => string | null) => {
    setMessage(null);
    setError(null);
    try {
      const value = await action.run(fn);
      setMessage(done ? done(value) : null);
      return value;
    } catch (e) {
      setError(e instanceof Error ? e.message : t('events.errors.unknown'));
      return undefined;
    }
  };

  const goToRoom = async (fn: () => ReturnType<typeof eventsService.enter>) => {
    const roomId = await run(fn);
    if (roomId) router.push(ROUTES.worldRoom(roomId));
  };

  const onPrimary = () => {
    switch (main) {
      case 'join':
      case 'request':
      case 'joinWaitlist':
        return void run(() => eventsService.join(event.id), (outcome) => (outcome === 'going' ? t('events.detail.nowGoing') : outcome === 'waitlisted' ? t('events.detail.nowWaitlisted') : t('events.detail.requestSent')));
      case 'accept':
        return void run(() => eventsService.respondToInvitation(event.id, true), (s) => (s === 'waitlisted' ? t('events.detail.nowWaitlisted') : t('events.detail.nowGoing')));
      case 'leave':
      case 'withdraw':
      case 'leaveWaitlist':
        return void run(() => eventsService.leave(event.id), () => t('events.detail.left'));
      case 'enter':
        return void goToRoom(() => eventsService.enter(event.id));
      case 'start':
        return void goToRoom(() => eventsService.start(event.id));
      default:
    }
  };

  const onHostAction = (a: HostAction) => {
    const go = () => (a === 'start' ? void goToRoom(() => eventsService.start(event.id)) : void run(() => eventsService.setStatus(event.id, HOST_ACTION_STATUS[a])));
    if (a === 'cancel' || a === 'end') {
      confirmAction({ title: HOST_ACTION_LABEL[a], message: t(a === 'cancel' ? 'events.detail.confirmCancel' : 'events.detail.confirmEnd'), confirmLabel: HOST_ACTION_LABEL[a], cancelLabel: t('common.shared.cancel'), destructive: true, onConfirm: go });
    } else go();
  };

  const when = `${formatDate(event.startsAt, 'long')} ${formatTime(event.startsAt)}`;
  const link = Linking.createURL(`events/${event.id}`);
  const decline = event.myStatus === 'invited';
  const venue = venues.find((v) => v.definition.id === event.venueId)?.definition.name ?? event.venueId;
  const going = people.data ?? [];
  const primaryIcon = main === 'enter' || main === 'start' ? 'arrow-right' : main === 'leave' || main === 'withdraw' || main === 'leaveWaitlist' ? 'close' : 'check';
  const quiet = main === 'leave' || main === 'withdraw' || main === 'leaveWaitlist';
  const back = () => (router.canGoBack() ? router.back() : router.replace(ROUTES.events));

  return (
    <View style={styles.root}>
      <Photo source={event.coverImage ? { uri: event.coverImage } : venueCardArt(event.venueId)} style={styles.picture} accessibilityLabel={venue} accessible />
      <View style={[styles.floating, { top: insets.top + 4 }]}>
        <IconButton icon="chevron-left" variant="glass" label={t('common.shared.back')} onPress={back} />
        <IconButton icon="send" variant="glass" label={t('events.detail.share')} onPress={() => setSharing(true)} />
      </View>

      <View style={styles.sheet}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.body}
          refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={colors.primary} />}
        >
          <View>
            <View style={styles.pill}>
              <Badge label={CATEGORY_LABEL[category]} tone="primary" />
              {event.status === 'scheduled' ? null : (
                <Badge label={STATUS_LABEL[event.status]} tone={event.status === 'live' ? 'live' : event.status === 'cancelled' || event.status === 'draft' ? 'warning' : 'neutral'} dot={event.status === 'live'} />
              )}
            </View>
            <Text variant="display" accessibilityRole="header" style={{ marginTop: 10, fontSize: 30, lineHeight: 34, letterSpacing: -1.4 }}>
              {event.title}
            </Text>
          </View>

          {isDemoId(event.ownerId) ? <Notice tone="info" message={t('common.demo.eventNotice')} /> : null}
          {event.status === 'cancelled' ? <Notice tone="warning" message={t('events.detail.cancelledNotice')} /> : null}
          {event.status === 'ended' ? <Notice tone="info" message={t('events.detail.endedNotice')} /> : null}
          {(event.status === 'live' || event.status === 'paused') && !mediaProvider.available ? <Notice tone="info" message={t('events.media.unavailable')} /> : null}
          {event.myStatus === 'invited' ? <Notice tone="info" title={t('events.detail.invitedTitle')} message={t('events.detail.invitedMessage')} /> : null}
          {decline ? <Button label={t('events.actions.decline')} variant="secondary" compact disabled={action.isPending} onPress={() => void run(() => eventsService.leave(event.id), () => t('events.detail.declined'))} /> : null}
          {event.myStatus === 'requested' ? <Notice tone="info" message={t('events.detail.requestedNotice')} /> : null}
          {event.myStatus === 'waitlisted' ? <Notice tone="info" message={t('events.detail.waitlistedNotice')} /> : null}
          {event.myStatus === 'removed' || event.myStatus === 'blocked' ? <Notice tone="error" message={t('events.detail.removedNotice')} /> : null}
          {error ? <Notice tone="error" message={error} /> : null}
          {message ? <Notice tone="success" message={message} /> : null}

          <ListGroup>
            <ListRow
              icon="calendar"
              title={formatDate(event.startsAt, 'dayMonthWeekday')}
              subtitle={[`${formatTime(event.startsAt)} – ${formatTime(event.endsAt)}`, soon && soon.unit !== 'days' ? t(soon.unit === 'minutes' ? 'events.detail.startsInMinutes' : 'events.detail.startsInHours', { count: soon.value }) : null, zoneDiffers ? t('events.detail.inEventZone', { time: clockInZone(event.startsAt, event.timezone, locale), zone: event.timezone }) : null].filter(Boolean).join(' · ')}
            />
            <ListRow icon="pin" title={venue} subtitle={t('events.detail.virtualPlace')} onPress={() => router.push(ROUTES.worldVenue(event.venueId))} />
            <ListRow leading={<Avatar name={event.ownerName} userId={event.ownerId} size={44} />} title={t('events.card.host', { name: event.ownerName })} subtitle={`@${event.ownerUsername}`} onPress={() => router.push(ROUTES.user(event.ownerUsername))} />
          </ListGroup>

          {event.description ? (
            <Text variant="body" tone="secondary" style={{ fontSize: 13, lineHeight: 21 }}>
              {event.description}
            </Text>
          ) : null}

          <Pressable accessibilityRole="button" accessibilityLabel={t('events.detail.people')} onPress={() => router.push(ROUTES.eventPeople(event.id))} style={styles.going}>
            <FaceStack size={36} people={going.map((p) => ({ id: p.userId, name: p.displayName, uri: p.avatarUrl }))} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="bodyStrong" style={{ fontSize: 13 }}>
                {t('events.card.joining', { count: event.goingCount })}
              </Text>
              {staff && event.waitlistCount > 0 ? (
                <Text variant="caption" tone="secondary">
                  {t('events.detail.waiting', { count: event.waitlistCount })}
                </Text>
              ) : null}
            </View>
            <Icon name="chevron-right" size={18} color={colors.textSecondary} />
          </Pressable>

          <ListGroup title={t('events.detail.details')}>
            <ListRow icon="lock-open-outline" title={ACCESS_LABEL[event.access]} subtitle={JOIN_MODE_LABEL[event.joinMode]} />
            <ListRow icon="people" title={t('events.card.going', { count: event.goingCount, capacity: event.maxParticipants })} />
          </ListGroup>
          {event.rules ? (
            <View style={{ gap: 6 }}>
              <Text variant="subheading">{t('events.detail.rules')}</Text>
              <Text variant="body" tone="secondary">
                {event.rules}
              </Text>
            </View>
          ) : null}
          {event.tags.length > 0 ? (
            <View style={styles.badges}>
              {event.tags.map((tag) => (
                <Badge key={tag} label={`#${tag}`} />
              ))}
            </View>
          ) : null}

          {canEdit(event, me) ? <Button label={t('events.detail.edit')} icon="pen" variant="ghost" onPress={() => router.push(ROUTES.eventEdit(event.id))} /> : null}
          {!host ? <ReportButton targetKind="event" targetId={event.id} /> : null}

          {host ? (
            <Card>
              <View style={{ gap: 12 }}>
                <Text variant="subheading">{t('events.detail.hostControls')}</Text>
                <View style={styles.row}>
                  {hostActions(event, now).map((a) => (
                    <Button key={a} label={HOST_ACTION_LABEL[a]} variant={a === 'cancel' || a === 'end' ? 'secondary' : 'primary'} compact disabled={action.isPending} onPress={() => onHostAction(a)} />
                  ))}
                </View>
              </View>
            </Card>
          ) : null}
        </ScrollView>
      </View>

      <ShareSheet
        visible={sharing}
        onClose={() => setSharing(false)}
        share={{ kind: 'event', id: event.id }}
        text={t('events.shared.text')}
        preview={{ title: event.title, text: when, image: event.coverImage ? { uri: event.coverImage } : venueCardArt(event.venueId) }}
        outside={{ message: `${event.title} · ${when} ${link}`, link }}
      />

      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        {reminder.available && event.status !== 'ended' && event.status !== 'cancelled' ? (
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: reminder.on }}
            accessibilityLabel={t('events.detail.remind')}
            disabled={reminder.set.isPending}
            onPress={() => reminder.set.mutate(!reminder.on, { onSuccess: () => setMessage(reminder.on ? t('events.detail.reminderOff') : t('events.detail.reminderOn')), onError: (e) => setError(e.message) })}
            style={({ pressed }) => [styles.bell, { opacity: pressed ? 0.75 : 1 }]}
          >
            <Icon name="bell" size={22} color={reminder.on ? colors.primaryInk : colors.text} />
          </Pressable>
        ) : null}
        {main !== 'none' ? <Button label={PRIMARY_ACTION_LABEL[main]} icon={primaryIcon} variant={quiet ? 'secondary' : 'primary'} height={60} flex loading={action.isPending} onPress={onPrimary} /> : null}
      </View>
    </View>
  );
}
