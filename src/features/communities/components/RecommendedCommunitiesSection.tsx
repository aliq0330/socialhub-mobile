import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { HorizontalList, QueryBoundary, SectionHeader } from '@/shared/components';

import { useRecommendedCommunities } from '../hooks/useCommunities';

import { CommunityCard } from './CommunityCard';

export function RecommendedCommunitiesSection() {
  const query = useRecommendedCommunities();
  return (
    <View>
      <SectionHeader
        title="Recommended communities"
        subtitle="Based on what is popular"
        actionLabel="See all"
        onActionPress={() => router.push(ROUTES.communities)}
      />
      <QueryBoundary
        query={query}
        emptyTitle="No recommendations yet"
        emptyDescription="Join a few communities and we will suggest more."
        emptyIcon="people-circle-outline"
      >
        {(communities) => (
          <HorizontalList
            data={communities}
            keyExtractor={(c) => c.id}
            renderItem={(community) => <CommunityCard community={community} />}
          />
        )}
      </QueryBoundary>
    </View>
  );
}
