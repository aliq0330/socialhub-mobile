import { router, Stack } from 'expo-router';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { IconButton, Notice, Screen } from '@/shared/components';

import { PostList } from '../components/PostList';
import { useCommunityPosts, useMyPostCommunities } from '../hooks/postQueries';
import { postsService } from '../services';

/** The posts members shared in one community. Posting is offered only to members who may post right now. */
export function CommunityPostsScreen({ communityId }: { communityId: string }) {
  const t = useT();
  const query = useCommunityPosts(communityId);
  const mine = useMyPostCommunities();
  const canPost = mine.data?.some((c) => c.id === communityId) === true;
  if (postsService.source === 'unavailable') {
    return <Screen><Notice tone="info" title={t('posts.feed.unavailableTitle')} message={t('posts.feed.unavailableText')} /></Screen>;
  }
  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen
        options={{
          headerRight: canPost
            ? () => <IconButton icon="plus" variant="solid" label={t('posts.community.newPost')} onPress={() => router.push(ROUTES.compose({ community: communityId }))} />
            : undefined,
        }}
      />
      <PostList query={query} variant="community" emptyTitle={t('posts.community.emptyTitle')} emptyDescription={t('posts.community.emptyText')} />
    </Screen>
  );
}
