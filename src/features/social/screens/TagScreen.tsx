import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { EmptyState, Notice, Screen, Text } from '@/shared/components';

import { PostList } from '../components/PostList';
import { normalizeTag } from '../domain/text';
import { useTagPosts } from '../hooks/postQueries';
import { postsService } from '../services';

/** Every post with one hashtag that I am allowed to see, newest first. */
export function TagScreen({ tag }: { tag: string }) {
  const t = useT();
  const normalized = normalizeTag(tag);
  const query = useTagPosts(normalized ?? '');
  if (postsService.source === 'unavailable') {
    return <Screen><Notice tone="info" title={t('posts.feed.unavailableTitle')} message={t('posts.feed.unavailableText')} /></Screen>;
  }
  if (!normalized) return <Screen><EmptyState icon="search" title={t('posts.tag.invalid')} /></Screen>;
  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <View style={{ gap: 4 }}>
        <Text variant="title" accessibilityRole="header" numberOfLines={1}>#{normalized}</Text>
      </View>
      <PostList query={query} emptyTitle={t('posts.tag.emptyTitle')} emptyDescription={t('posts.tag.emptyText')} />
    </Screen>
  );
}
