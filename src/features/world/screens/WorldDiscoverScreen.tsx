import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useStyles, type Theme } from '@/core/theme';
import { useVenueTypes } from '@/features/venues';
import { Badge, Button, Card, DemoDataNotice, GradientCover, ListItem, Notice, Screen, SectionHeader, Text, type IconName } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';

import { worldLayouts } from '../layouts';
import { useWorldContext } from '../hooks';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({ gap: { gap: t.spacing.md }, row: { flexDirection: 'row' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const } });

function VenueRow({ venueId }: { venueId: string }) {
  const t = useT();
  const types = useVenueTypes();
  const entry = types.find((x) => x.definition.id === venueId);
  const accent = useAccentColor(entry?.definition.visual.accent ?? 0);
  if (!entry) return null;
  const layout = worldLayouts.get(venueId);
  return (
    <Card padded={false} onPress={() => router.push(ROUTES.worldVenue(venueId))} accessibilityLabel={entry.definition.name}>
      <GradientCover color={accent} icon={entry.definition.visual.icon as IconName} height={84} />
      <View style={{ padding: 12, gap: 4 }}>
        <Text variant="subheading">{entry.definition.name}</Text>
        <Text tone="muted" numberOfLines={2}>
          {entry.definition.visual.tagline}
        </Text>
        {layout ? <Badge label={t('multiplayer.venueRow.upTarget', { max: layout.capacity.max, capacityTier: layout.capacityTier })} /> : null}
      </View>
    </Card>
  );
}

/** Entry of the virtual world: all venue types, plus events. */
export function WorldDiscoverScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { live } = useWorldContext();
  const types = useVenueTypes();
  return (
    <Screen title={t('common.shared.virtualWorld')} subtitle={t('multiplayer.worldDiscoverScreen.meetPeopleSharedPlaces')}>
      {live ? (
        <Notice tone="info" title={t('common.shared.live')} message={t('multiplayer.worldDiscoverScreen.roomsPlayersRealMovementSynced')} />
      ) : (
        <DemoDataNotice message={t('multiplayer.worldDiscoverScreen.demoWorldOtherPeopleRooms')} />
      )}
      <View style={styles.row}>
        <Button label={t('common.shared.events')} icon="calendar-outline" variant="secondary" compact onPress={() => router.push(ROUTES.worldEvents)} />
        <Button label={t('multiplayer.worldDiscoverScreen.text3DCharacterTest')} icon="cube-outline" variant="secondary" compact onPress={() => router.push(ROUTES.worldLab)} />
      </View>
      <SectionHeader title={t('multiplayer.worldDiscoverScreen.places')} subtitle={t('multiplayer.worldDiscoverScreen.venueCount', { count: types.length })} />
      <View style={styles.gap}>
        {types.map((t) => (
          <VenueRow key={t.definition.id} venueId={t.definition.id} />
        ))}
      </View>
      <ListItem title={t('multiplayer.worldDiscoverScreen.text3DRendering')} subtitle={t('multiplayer.worldDiscoverScreen.availableYetWorldShown2D')} />
    </Screen>
  );
}
