import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCurrentUserId } from '@/features/account/public';
import { ReportButton } from '@/features/moderation';
import { mediaProvider } from '@/features/voice/public';
import { ROUTES } from '@/core/config';
import { formatDate, formatTime, getActiveLanguage, INTL_LOCALES, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Badge, Button, Card, EmptyState, Icon, IconButton, Notice, Screen, Text } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { clockDiffers, clockInZone, deviceTimeZone } from '../engine/time';
import { HOST_ACTION_STATUS, canEdit, displayCategory, hostActions, isHost, isStaff, primaryAction, startsIn, type HostAction } from '../engine/rules';
import { useEvent, useEventAction } from '../hooks/eventQueries';
import { ACCESS_LABEL, CATEGORY_LABEL, HOST_ACTION_LABEL, JOIN_MODE_LABEL, PRIMARY_ACTION_LABEL, STATUS_LABEL } from '../labels';
import { eventsService } from '../services';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  header: { backgroundColor: t.colors.slate, paddingHorizontal: 12, paddingBottom: 26, gap: 22, overflow: 'hidden' as const },
  topRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  titleBlock: { paddingHorizontal: 8, gap: 10 },
  hostRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  hostMark: { width: 24, height: 24, borderRadius: 7, backgroundColor: t.colors.primary, alignItems: 'center' as const, justifyContent: 'center' as const },
  body: { paddingHorizontal: t.layout.screenPadding, paddingTop: 18, paddingBottom: t.spacing.xl, gap: 16 },
  infoRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 14, paddingVertical: 12 },
  infoBody: { flex: 1, minWidth: 0 },
  badges: { flexDirection: 'row' as const, gap: t.spacing.xs, flexWrap: 'wrap' as const },
  row: { flexDirection: 'row' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const },
  bar: { paddingTop: 12, paddingHorizontal: t.layout.screenPadding, borderTopWidth: 1, borderTopColor: t.colors.border, backgroundColor: t.colors.background, gap: 10 },
});

export function EventDetailScreen({ eventId }: { eventId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const me = useCurrentUserId();
  const query = useEvent(eventId);
  const action = useEventAction();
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

  const initials = event.ownerName.trim().split(/\s+/).slice(0, 2).map((w) => w[0] ?? '').join('').toUpperCase();
  const share = () => void Share.share({ message: `${event.title} · ${formatDate(event.startsAt, 'long')} ${formatTime(event.startsAt)}` });
  const decline = event.myStatus === 'invited';

  return (
    <View style={styles.root}>
      <ScrollView showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={colors.primary} />}>
        <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
          <View style={{ position: 'absolute', right: -20, bottom: -40, flexDirection: 'row', gap: 10, alignItems: 'flex-end', opacity: 0.22 }}>
            {[60, 110, 84, 140, 96].map((h, i) => <View key={i} style={{ width: 18, height: h, borderRadius: 9, backgroundColor: colors.primary }} />)}
          </View>
          <View style={styles.topRow}>
            <IconButton icon="chevron-left" variant="ghost" label={t('common.shared.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
            <View style={{ flex: 1 }} />
            <IconButton icon="share" variant="ghost" label={t('events.detail.share')} onPress={share} />
          </View>
          <View style={styles.titleBlock}>
            <Text variant="overline" style={{ color: colors.slateAccent, fontSize: 13, letterSpacing: 1 }}>{formatDate(event.startsAt, 'long')} · {formatTime(event.startsAt)}</Text>
            <Text variant="display" style={{ color: colors.onFeature, fontSize: 38, lineHeight: 42, letterSpacing: -1.2 }}>{event.title}</Text>
            <View style={styles.hostRow}>
              <View style={styles.hostMark}><Text variant="captionStrong" style={{ color: colors.onPrimary, fontSize: 10, fontWeight: '800' }}>{initials}</Text></View>
              <Text variant="caption" style={{ color: colors.slateDim, fontSize: 14, flexShrink: 1 }}>{t('events.card.host', { name: event.ownerName })}</Text>
            </View>
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.badges}>
            <Badge label={CATEGORY_LABEL[category]} />
            <Badge label={STATUS_LABEL[event.status]} tone={event.status === 'live' ? 'live' : event.status === 'cancelled' || event.status === 'draft' ? 'warning' : 'neutral'} dot={event.status === 'live'} />
          </View>

          {event.status === 'cancelled' ? <Notice tone="warning" message={t('events.detail.cancelledNotice')} /> : null}
          {event.status === 'ended' ? <Notice tone="info" message={t('events.detail.endedNotice')} /> : null}
          {(event.status === 'live' || event.status === 'paused') && !mediaProvider.available ? <Notice tone="info" message={t('events.media.unavailable')} /> : null}
          {event.myStatus === 'invited' ? <Notice tone="info" title={t('events.detail.invitedTitle')} message={t('events.detail.invitedMessage')} /> : null}
          {event.myStatus === 'requested' ? <Notice tone="info" message={t('events.detail.requestedNotice')} /> : null}
          {event.myStatus === 'waitlisted' ? <Notice tone="info" message={t('events.detail.waitlistedNotice')} /> : null}
          {event.myStatus === 'removed' || event.myStatus === 'blocked' ? <Notice tone="error" message={t('events.detail.removedNotice')} /> : null}
          {error ? <Notice tone="error" message={error} /> : null}
          {message ? <Notice tone="success" message={message} /> : null}

          <Card padded={false}>
            <View style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
              <View style={[styles.infoRow, { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
                <Icon name="clock" size={24} tone="muted" />
                <View style={styles.infoBody}>
                  <Text variant="bodyStrong">{formatTime(event.startsAt)} – {formatTime(event.endsAt)}</Text>
                  {zoneDiffers ? <Text variant="caption" tone="muted">{t('events.detail.inEventZone', { time: clockInZone(event.startsAt, event.timezone, locale), zone: event.timezone })}</Text> : null}
                  {soon ? <Text variant="caption" tone="muted">{t(soon.unit === 'minutes' ? 'events.detail.startsInMinutes' : soon.unit === 'hours' ? 'events.detail.startsInHours' : 'events.detail.startsInDays', { count: soon.value })}</Text> : null}
                </View>
              </View>
              <View style={[styles.infoRow, { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
                <Icon name="lock-open-outline" size={24} tone="muted" />
                <View style={styles.infoBody}>
                  <Text variant="bodyStrong">{ACCESS_LABEL[event.access]}</Text>
                  <Text variant="caption" tone="muted">{JOIN_MODE_LABEL[event.joinMode]}</Text>
                </View>
              </View>
              <Pressable accessibilityRole="button" onPress={() => router.push(ROUTES.eventPeople(event.id))} style={styles.infoRow}>
                <Icon name="people" size={24} tone="muted" />
                <View style={styles.infoBody}>
                  <Text variant="bodyStrong">{t('events.card.going', { count: event.goingCount, capacity: event.maxParticipants })}</Text>
                  <Text variant="caption" tone="muted">{staff && event.waitlistCount > 0 ? t('events.detail.waiting', { count: event.waitlistCount }) : t('events.detail.people')}</Text>
                </View>
                <Icon name="chevron-right" size={20} tone="muted" />
              </Pressable>
            </View>
          </Card>

          {event.description ? <View style={{ gap: 6 }}><Text variant="subheading">{t('events.detail.about')}</Text><Text variant="body" tone="secondary">{event.description}</Text></View> : null}
          {event.rules ? <View style={{ gap: 6 }}><Text variant="subheading">{t('events.detail.rules')}</Text><Text variant="body" tone="secondary">{event.rules}</Text></View> : null}
          {event.tags.length > 0 ? <View style={styles.badges}>{event.tags.map((tag) => <Badge key={tag} label={`#${tag}`} />)}</View> : null}

          {canEdit(event, me) ? <Button label={t('events.detail.edit')} icon="pen" variant="ghost" onPress={() => router.push(ROUTES.eventEdit(event.id))} /> : null}
          {!host ? <ReportButton targetKind="event" targetId={event.id} targetName={event.title} /> : null}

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
        </View>
      </ScrollView>

      {main !== 'none' || decline ? (
        <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) + 10 }]}>
          {main !== 'none' ? <Button label={PRIMARY_ACTION_LABEL[main]} fullWidth loading={action.isPending} onPress={onPrimary} /> : null}
          {decline ? <Button label={t('events.actions.decline')} variant="secondary" fullWidth disabled={action.isPending} onPress={() => void run(() => eventsService.leave(event.id), () => t('events.detail.declined'))} /> : null}
        </View>
      ) : null}
    </View>
  );
}
