import { router, Stack } from 'expo-router';
import { View, type ImageSourcePropType } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { Button, EmptyState, ErrorState, ImageTile, LoadingState, Notice, Screen, StatCell } from '@/shared/components';

import { PostCard } from '../components/PostCard';
import { normalizeTag } from '../domain/text';
import { mediaKey, useFollowTag, useMediaUrls, useTagPosts, useTagStats } from '../hooks/postQueries';
import { postsService } from '../services';
import type { Post } from '../types';

const author = (p: Post) => p.author.displayName ?? p.author.username ?? '';

/** Posts with a photo as picture tiles: one wide, then two side by side. */
function PictureTiles({ posts }: { posts: Post[] }) {
  const t = useT();
  const urls = useMediaUrls(posts.map((p) => p.media[0]!), true);
  const source = (p: Post): ImageSourcePropType | null => {
    const url = urls[mediaKey(p.media[0]!)];
    return url ? { uri: url } : null;
  };
  const tile = (p: Post, height: number, subtitle: string, radius?: number) => {
    const picture = source(p);
    return picture ? (
      <ImageTile source={picture} height={height} radius={radius} title={p.body.replace(/#\S+/g, '').trim() || author(p)} subtitle={subtitle} onPress={() => router.push(ROUTES.post(p.id))} />
    ) : null;
  };
  const [first, ...rest] = posts;
  if (!first) return null;
  return (
    <View style={{ gap: 12 }}>
      {tile(first, 180, `${author(first)} · ${t('posts.card.likesCount', { count: first.likeCount })}`)}
      {rest.length > 0 ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {rest.slice(0, 2).map((p) => (
            <View key={p.id} style={{ flex: 1 }}>{tile(p, 160, author(p), 20)}</View>
          ))}
          {rest.length === 1 ? <View style={{ flex: 1 }} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** One hashtag: its numbers, a follow button, its photos as tiles and its other posts as cards. */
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
  const posts = query.data?.posts ?? [];
  const pictured = posts.filter((p) => p.media[0]?.kind === 'image').slice(0, 3);
  const others = posts.filter((p) => !pictured.includes(p));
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
      {query.isPending ? <LoadingState layout="list" count={2} /> : null}
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}
      {query.data && posts.length === 0 ? <EmptyState icon="search" title={t('posts.tag.emptyTitle')} description={t('posts.tag.emptyText')} /> : null}
      <PictureTiles posts={pictured} />
      {others.map((post) => (
        <PostCard key={post.id} post={post} variant="feed" place={`#${normalized}`} quiet />
      ))}
      {query.hasNextPage ? (
        <Button label={t('posts.feed.loadMore')} variant="secondary" fullWidth loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} />
      ) : null}
    </Screen>
  );
}
