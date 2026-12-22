import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { isDemoId } from '@/core/demo';
import { formatDate, formatTime, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';

import type { EventItem } from '../engine/types';
import { STATUS_LABEL } from '../labels';

/** One event of a day: a date box, the title, then time · place · how many. */
export function EventRow({ event, venue }: { event: EventItem; venue: string }) {
  const t = useT();
  const { colors } = useTheme();
  const status = event.status === 'scheduled' || event.status === 'preparing' ? null : STATUS_LABEL[event.status];
  const mine = event.myStatus === 'going' ? t('events.card.youAreGoing') : event.myStatus === 'invited' ? t('events.card.invitedYou') : null;
  const line = [isDemoId(event.ownerId) ? t('common.demo.item') : null, status, formatTime(event.startsAt), venue, t('events.card.people', { count: event.goingCount }), mine].filter(Boolean).join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${line}`}
      onPress={() => router.push(ROUTES.event(event.id))}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, opacity: pressed ? 0.7 : 1 })}
    >
      <View style={{ width: 52, paddingVertical: 8, borderRadius: 18, alignItems: 'center', backgroundColor: event.myStatus === 'going' ? colors.primary : colors.surfaceSecondary }}>
        <Text variant="captionStrong" style={{ fontSize: 10, lineHeight: 13, color: event.myStatus === 'going' ? colors.onPrimary : colors.text, textTransform: 'uppercase' }}>
          {formatDate(event.startsAt, 'monthShort')}
        </Text>
        <Text variant="title" style={{ fontSize: 21, lineHeight: 26, fontWeight: '800', color: event.myStatus === 'going' ? colors.onPrimary : colors.text }}>
          {formatDate(event.startsAt, 'dayNumber')}
        </Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="bodyStrong" numberOfLines={2}>
          {event.title}
        </Text>
        <Text variant="caption" tone="secondary" numberOfLines={1} style={{ marginTop: 2 }}>
          {line}
        </Text>
      </View>
      <Icon name="chevron-right" size={18} color={colors.textSecondary} />
    </Pressable>
  );
}
