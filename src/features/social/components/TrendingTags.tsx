import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { EmptyState, ErrorState, Icon, LoadingState, Notice, SectionHeader, Text } from '@/shared/components';
import { formatCount } from '@/shared/utils';

import { useTrendingTags } from '../hooks/postQueries';
import { postsService } from '../services';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md, paddingVertical: t.spacing.md, borderBottomWidth: 1, borderBottomColor: t.colors.border },
  rank: { width: 28, textAlign: 'center' as const },
  body: { flex: 1, minWidth: 0 },
});

/** Tags that real public posts of the last 7 days use most (by how many different people used them). Nothing is made up. */
export function TrendingTags({ limit = 10 }: { limit?: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const query = useTrendingTags(limit);

  let body;
  if (postsService.source === 'unavailable') body = <Notice tone="info" message={t('posts.trending.unavailable')} />;
  else if (query.isPending) body = <LoadingState layout="list" count={3} />;
  else if (query.isError) body = <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />;
  else if (query.data.length === 0) body = <EmptyState icon="trending-up" title={t('posts.trending.emptyTitle')} description={t('posts.trending.emptyText')} />;
  else {
    body = (
      <View>
        {query.data.map((item, i) => (
          <Pressable key={item.tag} accessibilityRole="button" onPress={() => router.push(ROUTES.tag(item.tag))} style={styles.row}>
            <Text variant="captionStrong" tone="muted" style={styles.rank}>{i + 1}</Text>
            <View style={styles.body}>
              <Text variant="bodyStrong" numberOfLines={1}>#{item.tag}</Text>
              <Text variant="caption" tone="secondary">{[t('posts.trending.posts', { count: item.postCount, formatted: formatCount(item.postCount) }), t('posts.trending.people', { count: item.authorCount, formatted: formatCount(item.authorCount) })].join(' · ')}</Text>
            </View>
            <Icon name="chevron-forward" size={18} tone="muted" />
          </Pressable>
        ))}
      </View>
    );
  }
  return (
    <View>
      <SectionHeader title={t('posts.trending.title')} subtitle={t('posts.trending.subtitle')} />
      {body}
    </View>
  );
}
