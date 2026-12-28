import { Stack } from 'expo-router';
import { View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { Button, EmptyState, Notice, Screen, StatCell } from '@/shared/components';

import { PostList } from '../components/PostList';
import { normalizeTag } from '../domain/text';
import { useFollowTag, useTagPosts, useTagStats } from '../hooks/postQueries';
import { postsService } from '../services';

/** One hashtag: its numbers, a follow button, and its posts. */
export function TagScreen({ tag }: { tag: string }) {
  const t = useT();
  const normalized = normalizeTag(tag);
  const query = useTagPosts(normalized ?? '');
  const stats = useTagStats(normalized ?? '');
  const follow = useFollowTag(normalized ?? '');
  if (postsService.source === 'unavailable') {
    return <Screen><Notice tone="info" title={t('posts.feed.unavailableTitle')} message={t('posts.feed.unavailableText')} /></Screen>;
  }
  if (!normalized) return <Screen><EmptyState icon="search" title={t('posts.tag.invalid')} /></Screen>;
  const numbers = stats.data;
  const header = () =>
    numbers ? (
      <Button compact label={numbers.following ? t('posts.tag.following') : t('posts.tag.follow')} variant={numbers.following ? 'secondary' : 'primary'} loading={follow.isPending} onPress={() => follow.mutate(!numbers.following)} />
    ) : null;

  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); void stats.refetch(); }} gap={12}>
      <Stack.Screen options={{ title: `#${normalized}`, headerRight: header }} />
      {numbers ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <StatCell value={formatNumber(numbers.posts)} label={t('posts.tag.posts')} />
          <StatCell value={formatNumber(numbers.people)} label={t('posts.tag.people')} />
          <StatCell value={formatNumber(numbers.today)} label={t('posts.tag.today')} />
        </View>
      ) : null}
      <PostList query={query} emptyTitle={t('posts.tag.emptyTitle')} emptyDescription={t('posts.tag.emptyText')} />
    </Screen>
  );
}
