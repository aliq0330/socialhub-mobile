import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { HorizontalList, QueryBoundary, SectionHeader } from '@/shared/components';

import { useRecommendedCommunities } from '../hooks/communityQueries';

import { CommunityCard } from './CommunityCard';
import { useT } from '@/core/i18n';

export function RecommendedCommunitiesSection() {
  const t = useT();
  const query = useRecommendedCommunities();
  return (
    <View>
      <SectionHeader
        title={t('communities.recommendedCommunitiesSection.recommendedCommunities')}
        subtitle={t('communities.recommendedCommunitiesSection.basedWhatPopular')}
        actionLabel={t('common.shared.seeAll')}
        onActionPress={() => router.push(ROUTES.communities)}
      />
      <QueryBoundary
        query={query}
        emptyTitle={t('communities.recommendedCommunitiesSection.recommendationsYet')}
        emptyDescription={t('communities.recommendedCommunitiesSection.joinFewCommunitiesWeSuggest')}
        emptyIcon="people-circle-outline"
      >
        {(communities) => (
          <HorizontalList
            data={communities}
            keyExtractor={(c) => c.id}
            renderItem={(community) => <CommunityCard community={community} onPress={() => router.push(ROUTES.community(community.id))} />}
          />
        )}
      </QueryBoundary>
    </View>
  );
}
