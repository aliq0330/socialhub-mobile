import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { ErrorState, HorizontalList, LoadingState, SectionHeader } from '@/shared/components';

import { useEnterRoom, useVenueActions, useVenueOverview } from '../hooks';

import { VenueCard } from './VenueCard';

/** Home contribution: featured venues as a carousel. */
export function VirtualPlacesSection() {
  const { items, query } = useVenueOverview();
  const actions = useVenueActions();
  const enter = useEnterRoom();
  const featured = items.filter((i) => i.definition.featured);

  return (
    <View>
      <SectionHeader
        title="Virtual places"
        subtitle="Step in with your avatar"
        actionLabel="See all"
        onActionPress={() => router.push(ROUTES.venues)}
      />
      {query.isPending ? <LoadingState /> : null}
      {query.isError ? <ErrorState onRetry={() => void query.refetch()} /> : null}
      {query.isSuccess ? (
        <HorizontalList
          data={featured}
          keyExtractor={(i) => i.definition.id}
          renderItem={(item) => (
            <VenueCard
              compact
              item={item}
              onOpen={() => router.push(ROUTES.venue(item.definition.id))}
              onJoin={() => enter(() => actions.quickJoin(item.definition.id))}
            />
          )}
        />
      ) : null}
    </View>
  );
}
