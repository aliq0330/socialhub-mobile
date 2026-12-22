import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { venueCardArt } from '@/core/venueArt';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Button, Card, GradientCover, Icon, Text } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';
import { formatCount } from '@/shared/utils';

import type { VenueOverviewItem } from '../types';

import { categoryLabel } from '../utils';
import { AvailabilityBadge } from './AvailabilityBadge';
import { useT } from '@/core/i18n';

interface VenueCardProps {
  item: VenueOverviewItem;
  /** Opens the venue detail screen. */
  onOpen: () => void;
  /** Quick-joins a room. Resolves to an error message, or null on success. */
  onJoin: () => Promise<string | null>;
  /** Fixed-width card for horizontal carousels. */
  compact?: boolean;
}

const createStyles = (t: Theme) => ({
  compact: { width: 260 },
  body: { padding: t.spacing.md, gap: t.spacing.sm },
  coverRow: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.xs, flexWrap: 'wrap' as const },
  footer: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: t.spacing.md },
  error: { marginTop: t.spacing.xs },
});

export function VenueCard({ item, onOpen, onJoin, compact }: VenueCardProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { definition, availability } = item;
  const accent = useAccentColor(definition.visual.accent);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unavailable = availability.status === 'unavailable';

  const join = async () => {
    setJoining(true);
    setError(null);
    setError(await onJoin());
    setJoining(false);
  };

  return (
    <Card padded={false} style={compact ? styles.compact : undefined}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${definition.name}. ${availability.status}`}>
      <GradientCover color={accent} picture={venueCardArt(definition.id)} height={compact ? 110 : 150}>
        <View style={styles.coverRow}>
          <Badge label={categoryLabel(definition.category)} />
          <AvailabilityBadge status={availability.status} />
        </View>
      </GradientCover>
      <View style={styles.body}>
        <Text variant="subheading" numberOfLines={1}>
          {definition.name}
        </Text>
        <Text variant="caption" tone="secondary" numberOfLines={compact ? 1 : 2}>
          {definition.visual.tagline}
        </Text>
        <View style={styles.row}>
          <Icon name="people-outline" size={14} tone="secondary" />
          <Text variant="captionStrong" tone="secondary">
            {t('venues.venueCard.inRooms', { count: availability.participantCount, formatted: formatCount(availability.participantCount) })}
          </Text>
          {availability.dataSource.simulated ? <Badge label={t('venues.venueCard.simulated')} icon="flask-outline" /> : null}
        </View>
      </View>
      </Pressable>
      <View style={[styles.body, { paddingTop: 0 }]}>
        <View style={styles.footer}>
          <Text variant="caption" tone="muted" style={{ flex: 1 }} numberOfLines={1}>
            {unavailable
              ? (availability.reason ?? t('common.shared.unavailable'))
              : t('venues.venueCard.roomsOpen', { joinableRooms: availability.joinableRooms, openRooms: availability.openRooms })}
          </Text>
          <Button
            label={availability.joinableRooms > 0 ? t('common.shared.join') : t('common.shared.openRoom')}
            icon="enter-outline"
            compact
            loading={joining}
            disabled={unavailable}
            onPress={() => void join()}
          />
        </View>
        {error ? (
          <Text variant="caption" tone="danger" style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}
