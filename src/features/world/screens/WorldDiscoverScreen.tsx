import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useStyles, type Theme } from '@/core/theme';
import { useVenueTypes } from '@/features/venues';
import { Badge, Button, Card, DemoDataNotice, GradientCover, ListItem, Notice, Screen, SectionHeader, Text, type IconName } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';

import { worldLayouts } from '../layouts';
import { useWorldContext } from '../hooks';

const createStyles = (t: Theme) => ({ gap: { gap: t.spacing.md }, row: { flexDirection: 'row' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const } });

function VenueRow({ venueId }: { venueId: string }) {
  const types = useVenueTypes();
  const t = types.find((x) => x.definition.id === venueId);
  const accent = useAccentColor(t?.definition.visual.accent ?? 0);
  if (!t) return null;
  const layout = worldLayouts.get(venueId);
  return (
    <Card padded={false} onPress={() => router.push(ROUTES.worldVenue(venueId))} accessibilityLabel={t.definition.name}>
      <GradientCover color={accent} icon={t.definition.visual.icon as IconName} height={84} />
      <View style={{ padding: 12, gap: 4 }}>
        <Text variant="subheading">{t.definition.name}</Text>
        <Text tone="muted" numberOfLines={2}>
          {t.definition.visual.tagline}
        </Text>
        {layout ? <Badge label={`Up to ${layout.capacity.max} · target ${layout.capacityTier}`} /> : null}
      </View>
    </Card>
  );
}

/** Entry of the virtual world: all venue types, plus events. */
export function WorldDiscoverScreen() {
  const styles = useStyles(createStyles);
  const { live } = useWorldContext();
  const types = useVenueTypes();
  return (
    <Screen title="Virtual world" subtitle="Meet people in shared places">
      {live ? (
        <Notice tone="info" title="Live" message="Rooms and players are real. Movement is synced through Supabase Realtime. Early version: tested with a few simulated users, not on a crowd." />
      ) : (
        <DemoDataNotice message="Demo world: the other people in rooms are scripted bots running inside the app. Sign in with a real account to meet real people." />
      )}
      <View style={styles.row}>
        <Button label="Events" icon="calendar-outline" variant="secondary" compact onPress={() => router.push(ROUTES.worldEvents)} />
        <Button label="3D character test" icon="cube-outline" variant="secondary" compact onPress={() => router.push(ROUTES.worldLab)} />
      </View>
      <SectionHeader title="Places" subtitle={`${types.length} venues`} />
      <View style={styles.gap}>
        {types.map((t) => (
          <VenueRow key={t.definition.id} venueId={t.definition.id} />
        ))}
      </View>
      <ListItem title="3D rendering" subtitle="Not available yet. The world is shown as a 2D top-down map." />
    </Screen>
  );
}
