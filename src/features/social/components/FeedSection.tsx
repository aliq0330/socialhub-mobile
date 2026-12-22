import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { Notice, SectionHeader } from '@/shared/components';

import { useFeed } from '../hooks/postQueries';
import { postsService } from '../services';

import { PostList } from './PostList';

/** The post feed on Home: the title with a "write" link, then the posts you can see. */
export function FeedSection() {
  const t = useT();
  const query = useFeed('all');

  if (postsService.source === 'unavailable') {
    return (
      <View style={{ gap: 12 }}>
        <SectionHeader flush title={t('posts.feed.title')} />
        <Notice tone="info" title={t('posts.feed.unavailableTitle')} message={t('posts.feed.unavailableText')} />
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      <SectionHeader flush title={t('posts.feed.title')} actionLabel={t('home.links.write')} onActionPress={() => router.push(ROUTES.compose())} />
      <PostList
        query={query}
        variant="feed"
        emptyTitle={t('posts.feed.emptyTitle')}
        emptyDescription={t('posts.feed.emptyAll')}
        emptyActionLabel={t('posts.feed.emptyAction')}
        onEmptyAction={() => router.push(ROUTES.compose())}
      />
    </View>
  );
}
