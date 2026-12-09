import { View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Card, GradientCover, Icon, Text } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';
import { formatCount, formatRelativeTime } from '@/shared/utils';

import type { Post } from '../types';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  header: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md },
  headerText: { flex: 1 },
  media: { borderRadius: t.radius.md, overflow: 'hidden' as const },
  stats: { flexDirection: 'row' as const, gap: t.spacing.xl },
  stat: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.xs },
});

export function PostCard({ post }: { post: Post }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const accent = useAccentColor(post.accent);
  return (
    <Card style={{ gap: 12 }}>
      <View style={styles.header}>
        <Avatar name={post.authorName} size={40} />
        <View style={styles.headerText}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {post.authorName}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            @{post.authorHandle}
            {post.communityName ? t('create.postCard.in', { communityName: post.communityName }) : ''} · {formatRelativeTime(post.createdAt)}
          </Text>
        </View>
      </View>
      <Text variant="body">{post.body}</Text>
      {post.media ? (
        <View style={styles.media}>
          <GradientCover color={accent} icon={post.media === 'video' ? 'play-circle' : 'image'} height={150} />
        </View>
      ) : null}
      <View style={styles.stats}>
        <View style={styles.stat}>
          <Icon name="heart-outline" size={18} tone="secondary" />
          <Text variant="captionStrong" tone="secondary">
            {formatCount(post.likeCount)}
          </Text>
        </View>
        <View style={styles.stat}>
          <Icon name="chatbubble-outline" size={17} tone="secondary" />
          <Text variant="captionStrong" tone="secondary">
            {formatCount(post.commentCount)}
          </Text>
        </View>
      </View>
    </Card>
  );
}
