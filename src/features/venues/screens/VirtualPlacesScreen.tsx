import { router } from 'expo-router';
import { View } from 'react-native';

import { DemoDataNotice, EmptyState, ErrorState, LoadingState, Screen, SectionHeader } from '@/shared/components';

import { VenueCard } from '../components/VenueCard';
import { useVenueActions, useVenueOverview } from '../hooks';
import { ROUTES } from '@/core/config';
import type { VenueOverviewItem } from '../types';

/** Discovery screen for virtual venues. */
export function VirtualPlacesScreen() {
  const { items, query } = useVenueOverview();
  const actions = useVenueActions();

  const renderCard = (item: VenueOverviewItem) => (
    <VenueCard
      key={item.definition.id}
      item={item}
      onOpen={() => router.push(ROUTES.venue(item.definition.id))}
      onJoin={async () => {
        const result = await actions.quickJoin(item.definition.id);
        if (!result.ok) return result.error.message;
        router.push(ROUTES.venueRoom(result.value.id));
        return null;
      }}
    />
  );

  const featured = items.filter((i) => i.definition.featured);
  const more = items.filter((i) => !i.definition.featured);

  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <DemoDataNotice message="Simulated rooms and participant counts. Multiplayer with real people needs the realtime backend, which is not connected yet." />
      {query.isPending ? <LoadingState layout="list" count={3} /> : null}
      {query.isError ? <ErrorState onRetry={() => void query.refetch()} /> : null}
      {query.isSuccess && items.length === 0 ? (
        <EmptyState icon="business-outline" title="No virtual places" description="No venue types are installed." />
      ) : null}
      {featured.length > 0 ? (
        <View style={{ gap: 12 }}>
          <SectionHeader title="Featured places" subtitle="Enter with your avatar" />
          {featured.map(renderCard)}
        </View>
      ) : null}
      {more.length > 0 ? (
        <View style={{ gap: 12 }}>
          <SectionHeader title="More places" />
          {more.map(renderCard)}
        </View>
      ) : null}
    </Screen>
  );
}
