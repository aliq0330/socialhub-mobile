import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useCurrentUserId } from '@/features/account/public';
import { mediaProvider } from '@/features/voice/public';
import { ROUTES } from '@/core/config';
import { formatDateTime, getActiveLanguage, INTL_LOCALES, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Button, Card, EmptyState, GradientCover, Icon, Notice, Screen, Text } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';
import { confirmAction } from '@/shared/utils/dialog';

import { clockDiffers, clockInZone, deviceTimeZone } from '../engine/time';
import { HOST_ACTION_STATUS, canEdit, displayCategory, hostActions, isHost, isStaff, primaryAction, startsIn, type HostAction } from '../engine/rules';
import { EVENT_CATEGORIES } from '../engine/types';
import { useEvent, useEventAction } from '../hooks/eventQueries';
import { ACCESS_LABEL, CATEGORY_ICON, CATEGORY_LABEL, HOST_ACTION_LABEL, JOIN_MODE_LABEL, PRIMARY_ACTION_LABEL, STATUS_LABEL } from '../labels';
import { eventsService } from '../services';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.lg },
  badges: { flexDirection: 'row' as const, gap: t.spacing.xs, flexWrap: 'wrap' as const },
  meta: { flexDirection: 'row' as const, gap: t.spacing.sm, alignItems: 'flex-start' as const },
  metaText: { flex: 1 },
  row: { flexDirection: 'row' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const },
});

export function EventDetailScreen({ eventId }: { eventId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const me = useCurrentUserId();
  const query = useEvent(eventId);
  const action = useEventAction();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const event = query.data;
  const accent = useAccentColor(event ? EVENT_CATEGORIES.indexOf(displayCategory(event)) : 0);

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

  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <View style={styles.gap}>
        <Card padded={false}>
          <GradientCover color={accent} icon={CATEGORY_ICON[category]} height={110}>
            <View style={styles.badges}>
              <Badge label={CATEGORY_LABEL[category]} />
              <Badge label={STATUS_LABEL[event.status]} tone={event.status === 'live' ? 'danger' : event.status === 'cancelled' || event.status === 'draft' ? 'warning' : 'neutral'} />
            </View>
          </GradientCover>
          <View style={{ padding: 16, gap: 12 }}>
            <Text variant="title">{event.title}</Text>
            <View style={styles.meta}>
              <Icon name="time-outline" tone="secondary" />
              <View style={styles.metaText}>
                <Text variant="bodyStrong">{formatDateTime(event.startsAt)}</Text>
                {zoneDiffers ? <Text variant="caption" tone="secondary">{t('events.detail.inEventZone', { time: clockInZone(event.startsAt, event.timezone, locale), zone: event.timezone })}</Text> : null}
                {soon ? <Text variant="caption" tone="secondary">{t(soon.unit === 'minutes' ? 'events.detail.startsInMinutes' : soon.unit === 'hours' ? 'events.detail.startsInHours' : 'events.detail.startsInDays', { count: soon.value })}</Text> : null}
              </View>
            </View>
            <View style={styles.meta}>
              <Icon name="person-outline" tone="secondary" />
              <Text variant="body" style={styles.metaText}>{t('events.card.host', { name: event.ownerName })}</Text>
            </View>
            <View style={styles.meta}>
              <Icon name="people-outline" tone="secondary" />
              <Text variant="body" style={styles.metaText}>
                {t('events.card.going', { count: event.goingCount, capacity: event.maxParticipants })}
                {staff && event.waitlistCount > 0 ? ` · ${t('events.detail.waiting', { count: event.waitlistCount })}` : ''}
              </Text>
            </View>
            <View style={styles.meta}>
              <Icon name="lock-open-outline" tone="secondary" />
              <Text variant="body" style={styles.metaText}>{ACCESS_LABEL[event.access]} · {JOIN_MODE_LABEL[event.joinMode]}</Text>
            </View>
          </View>
        </Card>

        {event.status === 'cancelled' ? <Notice tone="warning" message={t('events.detail.cancelledNotice')} /> : null}
        {event.status === 'ended' ? <Notice tone="info" message={t('events.detail.endedNotice')} /> : null}
        {(event.status === 'live' || event.status === 'paused') && !mediaProvider.available ? <Notice tone="info" message={t('events.media.unavailable')} /> : null}
        {event.myStatus === 'invited' ? <Notice tone="info" title={t('events.detail.invitedTitle')} message={t('events.detail.invitedMessage')} /> : null}
        {event.myStatus === 'requested' ? <Notice tone="info" message={t('events.detail.requestedNotice')} /> : null}
        {event.myStatus === 'waitlisted' ? <Notice tone="info" message={t('events.detail.waitlistedNotice')} /> : null}
        {event.myStatus === 'removed' || event.myStatus === 'blocked' ? <Notice tone="error" message={t('events.detail.removedNotice')} /> : null}
        {error ? <Notice tone="error" message={error} /> : null}
        {message ? <Notice tone="success" message={message} /> : null}

        {main !== 'none' ? <Button label={PRIMARY_ACTION_LABEL[main]} loading={action.isPending} onPress={onPrimary} /> : null}
        {event.myStatus === 'invited' ? <Button label={t('events.actions.decline')} variant="secondary" disabled={action.isPending} onPress={() => void run(() => eventsService.leave(event.id), () => t('events.detail.declined'))} /> : null}

        <View style={styles.row}>
          <Button label={t('events.detail.people')} icon="people" variant="secondary" onPress={() => router.push(ROUTES.eventPeople(event.id))} />
          {canEdit(event, me) ? <Button label={t('events.detail.edit')} icon="create-outline" variant="secondary" onPress={() => router.push(ROUTES.eventEdit(event.id))} /> : null}
        </View>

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

        {event.description ? <Card><View style={{ gap: 6 }}><Text variant="subheading">{t('events.detail.about')}</Text><Text variant="body">{event.description}</Text></View></Card> : null}
        {event.rules ? <Card><View style={{ gap: 6 }}><Text variant="subheading">{t('events.detail.rules')}</Text><Text variant="body">{event.rules}</Text></View></Card> : null}
        {event.tags.length > 0 ? <View style={styles.badges}>{event.tags.map((tag) => <Badge key={tag} label={`#${tag}`} />)}</View> : null}
      </View>
    </Screen>
  );
}
