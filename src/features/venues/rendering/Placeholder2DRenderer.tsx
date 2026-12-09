import { View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, Icon, Text, type IconName } from '@/shared/components';

import type { SceneAvatar, SceneZone, ZoneKind } from '../engine';

import type { VenueRendererProps } from './types';
import { useT } from '@/core/i18n';

const ZONE_ICONS: Record<ZoneKind, IconName> = {
  stage: 'mic-outline',
  seating: 'grid-outline',
  floor: 'musical-notes-outline',
  vip: 'diamond-outline',
  lounge: 'cafe-outline',
  bar: 'wine-outline',
  tables: 'restaurant-outline',
  field: 'leaf-outline',
  bench: 'people-outline',
  other: 'square-outline',
};

const MAX_FACES = 8;

const createStyles = (t: Theme) => ({
  wrap: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  zone: {
    flexGrow: 1,
    flexBasis: '47%' as const,
    minHeight: 92,
    padding: t.spacing.md,
    gap: t.spacing.sm,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  header: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.xs },
  title: { flex: 1 },
  faces: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 4 },
});

function ZoneTile({ zone, avatars, highlightUserId }: { zone: SceneZone; avatars: SceneAvatar[]; highlightUserId?: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const shown = avatars.slice(0, MAX_FACES);
  const extra = zone.occupants - shown.length;
  const count = zone.capacity ? `${zone.occupants}/${zone.capacity}` : String(zone.occupants);
  return (
    <View style={styles.zone} accessibilityLabel={t('venues.zoneTile.people', { label: zone.label, count })}>
      <View style={styles.header}>
        <Icon name={ZONE_ICONS[zone.kind]} size={16} color={colors.primary} />
        <Text variant="captionStrong" style={styles.title} numberOfLines={1}>
          {zone.label}
        </Text>
        {zone.restricted ? <Icon name="lock-closed" size={12} tone="muted" /> : null}
        <Text variant="caption" tone="secondary">
          {count}
        </Text>
      </View>
      <View style={styles.faces}>
        {shown.map((a) => (
          <View
            key={a.userId}
            style={a.userId === highlightUserId ? { borderRadius: 14, borderWidth: 2, borderColor: colors.primary } : undefined}
          >
            <Avatar name={a.displayName} size={24} />
          </View>
        ))}
        {extra > 0 ? (
          <Text variant="caption" tone="secondary" style={{ alignSelf: 'center', marginLeft: 4 }}>
            +{extra}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Default 2D renderer: draws zones as tiles with occupant avatars. A future
 * Three.js / React Three Fiber renderer replaces this by registering under
 * another id; it receives the exact same `SceneModel`.
 */
export function Placeholder2DRenderer({ model, highlightUserId }: VenueRendererProps) {
  const styles = useStyles(createStyles);
  const byZone = new Map<string, SceneAvatar[]>();
  for (const avatar of model.avatars) {
    const key = avatar.zoneId ?? '';
    byZone.set(key, [...(byZone.get(key) ?? []), avatar]);
  }
  return (
    <View style={styles.wrap}>
      {model.zones.map((zone) => (
        <ZoneTile key={zone.id} zone={zone} avatars={byZone.get(zone.id) ?? []} highlightUserId={highlightUserId} />
      ))}
    </View>
  );
}
