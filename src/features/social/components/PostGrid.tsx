import { router } from 'expo-router';
import { Image, Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Button, Icon, Text } from '@/shared/components';

import { mediaKey, useMediaUrls } from '../hooks/postQueries';
import type { Post } from '../types';

interface PostGridProps {
  posts: Post[];
  /** Tiles in a row: 3 on my page (110 high), 2 on someone else's (130 high). */
  columns: 2 | 3;
  hasMore: boolean;
  loadingMore: boolean;
  onMore: () => void;
}

/** A person's posts as tiles: the first photo of each, or the words of a post without one. */
export function PostGrid({ posts, columns, hasMore, loadingMore, onMore }: PostGridProps) {
  const t = useT();
  const { colors } = useTheme();
  const height = columns === 3 ? 110 : 130;
  const photos = posts.map((p) => p.media.find((m) => m.kind === 'image'));
  const urls = useMediaUrls(photos.filter((m) => m !== undefined));
  const rows: number[][] = [];
  for (let i = 0; i < posts.length; i += columns) rows.push(Array.from({ length: columns }, (_, k) => i + k));

  return (
    <View style={{ gap: 8 }}>
      {rows.map((row) => (
        <View key={row[0]} style={{ flexDirection: 'row', gap: 8 }}>
          {row.map((i) => {
            const post = posts[i];
            if (!post) return <View key={i} style={{ flex: 1 }} />;
            const photo = photos[i];
            const url = photo ? urls[mediaKey(photo)] : undefined;
            const video = !photo && post.media.some((m) => m.kind === 'video');
            return (
              <Pressable
                key={post.id}
                accessibilityRole="button"
                accessibilityLabel={post.body || t('posts.profile.openPost')}
                onPress={() => router.push(ROUTES.post(post.id))}
                style={{ flex: 1, height, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.surface }}
              >
                {url ? (
                  <Image source={{ uri: url }} style={{ width: '100%', height: '100%' }} resizeMode="cover" accessibilityIgnoresInvertColors />
                ) : video ? (
                  <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="play" size={28} />
                  </View>
                ) : (
                  <Text variant="caption" numberOfLines={columns === 3 ? 6 : 7} style={{ padding: 10 }}>
                    {post.body}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
      {hasMore ? <Button label={loadingMore ? t('posts.feed.loadingMore') : t('posts.feed.loadMore')} variant="ghost" compact fullWidth loading={loadingMore} onPress={onMore} /> : null}
    </View>
  );
}
