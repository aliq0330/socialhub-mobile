import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT, useTDynamic } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useVenueTypes } from '@/features/venues';
import { Chip, DemoDataNotice, EarthTile, IconButton, Notice, Screen, Text, type IconName } from '@/shared/components';

import { useWorldContext } from '../hooks';

const createStyles = (t: Theme) => ({
  header: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 },
  bleed: { marginHorizontal: -t.layout.screenPadding, flexGrow: 0 },
  chips: { paddingHorizontal: t.layout.screenPadding, gap: 8 },
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 12 },
  cell: { width: '47.8%' as const },
});

/** The Dünya tab: every place of the virtual world as an earth-tone tile, filtered by what kind of place it is. */
export function WorldDiscoverScreen() {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const { live } = useWorldContext();
  const types = useVenueTypes();
  const [category, setCategory] = useState<string | null>(null);
  const categories = useMemo(() => [...new Set(types.map((x) => x.definition.category))], [types]);
  const shown = category ? types.filter((x) => x.definition.category === category) : types;

  return (
    <Screen safeTop gap={20}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text variant="title" accessibilityRole="header">
            {t('navigation.tabs.world')}
          </Text>
          <Text variant="caption" tone="secondary">
            {t('multiplayer.worldDiscoverScreen.venueCount', { count: types.length })}
          </Text>
        </View>
        <IconButton icon="calendar" label={t('common.shared.events')} onPress={() => router.push(ROUTES.events)} />
      </View>

      {live ? (
        <Notice tone="info" title={t('common.shared.live')} message={t('multiplayer.worldDiscoverScreen.roomsPlayersRealMovementSynced')} />
      ) : (
        <DemoDataNotice message={t('multiplayer.worldDiscoverScreen.demoWorldOtherPeopleRooms')} />
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
        <Chip label={t('explore.exploreScreen.all')} selected={category === null} onPress={() => setCategory(null)} />
        {categories.map((c) => (
          <Chip key={c} label={td(`venues.category.${c}`, c)} selected={category === c} onPress={() => setCategory(category === c ? null : c)} />
        ))}
      </ScrollView>

      <View style={styles.grid}>
        {shown.map((x) => (
          <View key={x.definition.id} style={styles.cell}>
            <EarthTile
              color={colors.accents[x.definition.visual.accent % colors.accents.length] ?? colors.primary}
              icon={x.definition.visual.icon as IconName}
              title={x.definition.name}
              subtitle={x.definition.visual.tagline}
              height={118}
              onPress={() => router.push(ROUTES.worldVenue(x.definition.id))}
            />
          </View>
        ))}
      </View>
    </Screen>
  );
}
