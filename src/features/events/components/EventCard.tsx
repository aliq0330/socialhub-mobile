import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Card, GradientCover, Icon, Text } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';
import { formatEventTime } from '@/shared/utils';

import { displayCategory } from '../engine/rules';
import { EVENT_CATEGORIES, type EventItem } from '../engine/types';
import { CATEGORY_ICON, CATEGORY_LABEL, STATUS_LABEL } from '../labels';

const createStyles = (t: Theme) => ({
  card: { width: 250 },
  body: { padding: t.spacing.md, gap: t.spacing.xs },
  meta: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.xs },
  badges: { flexDirection: 'row' as const, gap: t.spacing.xs },
});

export function EventCard({ event, fullWidth }: { event: EventItem; fullWidth?: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const category = displayCategory(event);
  const accent = useAccentColor(EVENT_CATEGORIES.indexOf(category));
  const live = event.status === 'live' || event.status === 'paused';
  const spots = t('events.card.going', { count: event.goingCount, capacity: event.maxParticipants });
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={event.title} onPress={() => router.push(ROUTES.event(event.id))}>
      <Card padded={false} style={fullWidth ? undefined : styles.card}>
        <GradientCover color={accent} icon={CATEGORY_ICON[category]} height={72}>
          <View style={styles.badges}>
            <Badge label={CATEGORY_LABEL[category]} />
            {live ? <Badge label={STATUS_LABEL[event.status]} tone="danger" icon="radio" /> : null}
            {event.status === 'cancelled' || event.status === 'draft' ? <Badge label={STATUS_LABEL[event.status]} tone="warning" /> : null}
          </View>
        </GradientCover>
        <View style={styles.body}>
          <Text variant="subheading" numberOfLines={2}>
            {event.title}
          </Text>
          <View style={styles.meta}>
            <Icon name="time-outline" size={14} tone="secondary" />
            <Text variant="caption" tone="secondary">
              {formatEventTime(event.startsAt)}
            </Text>
          </View>
          <View style={styles.meta}>
            <Icon name="people-outline" size={14} tone="secondary" />
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {spots} · {t('events.card.host', { name: event.ownerName })}
            </Text>
          </View>
          {event.myStatus === 'going' ? <Badge label={t('events.card.youAreGoing')} tone="primary" icon="checkmark-circle" /> : null}
          {event.myStatus === 'invited' ? <Badge label={t('events.card.invitedYou')} tone="info" icon="mail" /> : null}
        </View>
      </Card>
    </Pressable>
  );
}
