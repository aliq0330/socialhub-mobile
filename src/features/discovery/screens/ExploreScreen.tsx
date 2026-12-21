import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDate, formatTime, useT } from '@/core/i18n';
import { useIsModuleAvailable } from '@/core/modules';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { venueCardArt } from '@/core/venueArt';
import { useRecommendedCommunities } from '@/features/communities';
import { useUpcomingEvents, type EventItem } from '@/features/events';
import { useVenueTypes } from '@/features/venues';
import { useLiveVenues } from '@/features/world/public';
import { Chip, EmptyState, Icon, IconButton, ImageTile, ListGroup, ListRow, Screen, Text } from '@/shared/components';

import { COLUMN_HEIGHTS, filterVenueIds, toColumns, type ExploreFilter } from '../domain/explore';

const createStyles = (t: Theme) => ({
  search: { height: 48, borderRadius: 24, backgroundColor: t.colors.surface, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, paddingHorizontal: 16 },
  bleed: { marginHorizontal: -t.layout.screenPadding, flexGrow: 0 },
  chips: { paddingHorizontal: t.layout.screenPadding, gap: 8 },
  columns: { flexDirection: 'row' as const, gap: 10 },
  column: { flex: 1, minWidth: 0, gap: 10 },
});

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** The Explore tab: a search field, filters and every venue as a picture, with who is there or what is next. */
export function ExploreScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [filter, setFilter] = useState<ExploreFilter>('all');
  const venuesOn = useIsModuleAvailable('venues');
  const communitiesOn = useIsModuleAvailable('communities');
  const types = useVenueTypes();
  const live = useLiveVenues();
  const events = useUpcomingEvents();
  const communities = useRecommendedCommunities();

  const people = (id: string) => live[id]?.people ?? 0;
  const next = (id: string): EventItem | undefined => events.data?.find((e) => e.venueId === id);
  const line = (id: string) => {
    if (people(id) > 0) return t('explore.screen.people', { count: people(id) });
    const event = next(id);
    if (!event) return t('explore.screen.idle');
    const start = new Date(event.startsAt);
    if (sameDay(start, new Date())) return `${event.title} ${formatTime(start)}`;
    return formatDate(start, start.getTime() - Date.now() < 7 * 86_400_000 ? 'weekdayLong' : 'medium');
  };

  const shown = venuesOn ? filterVenueIds(types.map((v) => v.definition.id), filter, people) : [];
  const columns = toColumns(shown);
  const filters: { id: ExploreFilter; label: string }[] = [
    { id: 'all', label: t('explore.screen.all') },
    { id: 'live', label: t('explore.screen.live') },
    { id: 'music', label: t('explore.screen.music') },
    { id: 'games', label: t('explore.screen.games') },
    ...(communitiesOn ? [{ id: 'communities' as const, label: t('explore.screen.communities') }] : []),
  ];

  return (
    <Screen
      title={t('common.shared.explore')}
      safeTop
      gap={12}
      headerRight={<IconButton icon="people" label={t('explore.screen.findFriends')} onPress={() => router.push(ROUTES.findFriends)} />}
      refreshing={events.isRefetching}
      onRefresh={() => void events.refetch()}
    >
      <Pressable accessibilityRole="search" accessibilityLabel={t('explore.screen.searchPlaceholder')} onPress={() => router.push(ROUTES.search)} style={styles.search}>
        <Icon name="search" size={18} color={colors.textSecondary} />
        <Text variant="body" tone="secondary">
          {t('explore.screen.searchPlaceholder')}
        </Text>
      </Pressable>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
        {filters.map((f) => (
          <Chip key={f.id} label={f.label} selected={filter === f.id} onPress={() => setFilter(f.id)} />
        ))}
      </ScrollView>

      {filter === 'communities' ? (
        <>
          <ListGroup>
            {(communities.data ?? []).map((c) => (
              <ListRow key={c.id} icon="people" iconColor={colors.accents[1]} title={c.name} subtitle={t('explore.screen.members', { count: c.memberCount })} onPress={() => router.push(ROUTES.community(c.id))} />
            ))}
            <ListRow icon="compass-outline" title={t('explore.screen.allCommunities')} onPress={() => router.push(ROUTES.communities)} />
          </ListGroup>
        </>
      ) : shown.length === 0 ? (
        <EmptyState icon="compass-outline" title={t('explore.screen.emptyTitle')} description={t('explore.screen.emptyText')} />
      ) : (
        <View style={styles.columns}>
          {columns.map((ids, column) => (
            <View key={column} style={styles.column}>
              {ids.map((id, row) => (
                <ImageTile
                  key={id}
                  source={venueCardArt(id)}
                  height={COLUMN_HEIGHTS[column]![row % 4]!}
                  title={types.find((v) => v.definition.id === id)!.definition.name}
                  subtitle={line(id)}
                  onPress={() => router.push(ROUTES.worldVenue(id))}
                />
              ))}
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}
