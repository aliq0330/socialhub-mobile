import { router } from 'expo-router';
import { View } from 'react-native';

import { DemoDataNotice, EmptyState, ErrorState, LoadingState, Screen, SectionHeader } from '@/shared/components';

import { VenueCard } from '../components/VenueCard';
import { useEnterRoom, useVenueActions, useVenueOverview } from '../hooks';
import { ROUTES } from '@/core/config';
import type { VenueOverviewItem } from '../types';
import { useT } from '@/core/i18n';

/** Discovery screen for virtual venues. */
export function VirtualPlacesScreen() {
  const t = useT();
  const { items, query } = useVenueOverview();
  const actions = useVenueActions();
  const enter = useEnterRoom();

  const renderCard = (item: VenueOverviewItem) => (
    <VenueCard
      key={item.definition.id}
      item={item}
      onOpen={() => router.push(ROUTES.venue(item.definition.id))}
      onJoin={() => enter(() => actions.quickJoin(item.definition.id))}
    />
  );

  const featured = items.filter((i) => i.definition.featured);
  const more = items.filter((i) => !i.definition.featured);

  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <DemoDataNotice message={t('venues.virtualPlacesScreen.simulatedRoomsParticipantCountsMultipl')} />
      {query.isPending ? <LoadingState layout="list" count={3} /> : null}
      {query.isError ? <ErrorState onRetry={() => void query.refetch()} /> : null}
      {query.isSuccess && items.length === 0 ? (
        <EmptyState icon="business-outline" title={t('venues.virtualPlacesScreen.virtualPlaces')} description={t('venues.virtualPlacesScreen.venueTypesInstalled')} />
      ) : null}
      {featured.length > 0 ? (
        <View style={{ gap: 12 }}>
          <SectionHeader title={t('venues.virtualPlacesScreen.featuredPlaces')} subtitle={t('venues.virtualPlacesScreen.enterAvatar')} />
          {featured.map(renderCard)}
        </View>
      ) : null}
      {more.length > 0 ? (
        <View style={{ gap: 12 }}>
          <SectionHeader title={t('venues.virtualPlacesScreen.morePlaces')} />
          {more.map(renderCard)}
        </View>
      ) : null}
    </Screen>
  );
}
