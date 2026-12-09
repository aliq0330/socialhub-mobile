import { View } from 'react-native';

import { DemoDataNotice, QueryBoundary, Screen } from '@/shared/components';

import { CommunityCard } from '../components/CommunityCard';
import { useRecommendedCommunities } from '../hooks/useCommunities';
import { useT } from '@/core/i18n';

export function CommunitiesScreen() {
  const t = useT();
  const query = useRecommendedCommunities();
  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <DemoDataNotice message={t('communities.communitiesScreen.demoCommunitiesJoiningCreatingChannel')} />
      <QueryBoundary
        query={query}
        loadingLayout="list"
        emptyTitle={t('communities.communitiesScreen.communitiesYet')}
        emptyDescription={t('communities.communitiesScreen.communitiesJoinAppearHere')}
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
