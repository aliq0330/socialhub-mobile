import { View } from 'react-native';

import { DemoDataNotice, QueryBoundary, Screen } from '@/shared/components';

import { CommunityCard } from '../components/CommunityCard';
import { useRecommendedCommunities } from '../hooks/useCommunities';

export function CommunitiesScreen() {
  const query = useRecommendedCommunities();
  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <DemoDataNotice message="Demo communities. Joining, creating and channel chat need the backend." />
      <QueryBoundary
        query={query}
        loadingLayout="list"
        emptyTitle="No communities yet"
        emptyDescription="Communities you can join will appear here."
        emptyIcon="people-circle-outline"
      >
        {(communities) => (
          <View style={{ gap: 12 }}>
            {communities.map((community) => (
              <CommunityCard key={community.id} community={community} fullWidth />
            ))}
          </View>
        )}
      </QueryBoundary>
    </Screen>
  );
}
