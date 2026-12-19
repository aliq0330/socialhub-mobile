import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { useMyProfile } from '@/features/account/public';
import { Avatar, Chip, HorizontalList, Icon, Notice, SectionHeader, Text } from '@/shared/components';

import { useFeed } from '../hooks/postQueries';
import { postsService } from '../services';
import type { FeedScope } from '../types';

import { PostList } from './PostList';

const createStyles = (t: Theme) => ({
  prompt: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: t.spacing.md,
    padding: t.spacing.md,
    borderRadius: t.radius.xl,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surface,
  },
  promptText: { flex: 1, minHeight: 40, justifyContent: 'center' as const, paddingHorizontal: t.spacing.md, borderRadius: t.radius.pill, backgroundColor: t.colors.surfaceSecondary },
});

const SCOPES: ReadonlyArray<{ scope: FeedScope; label: 'scopeAll' | 'scopeFriends' | 'scopePublic' | 'scopeCommunities' }> = [
  { scope: 'all', label: 'scopeAll' },
  { scope: 'friends', label: 'scopeFriends' },
  { scope: 'public', label: 'scopePublic' },
  { scope: 'communities', label: 'scopeCommunities' },
];

/** The post feed on Home: a "what is on your mind" box, scope chips (all, friends, public, communities) and the posts. */
export function FeedSection() {
  const t = useT();
  const styles = useStyles(createStyles);
  const profile = useMyProfile();
  const [scope, setScope] = useState<FeedScope>('all');
  const query = useFeed(scope);
  const name = profile.data?.displayName ?? profile.data?.username ?? '';

  if (postsService.source === 'unavailable') {
    return (
      <View>
        <SectionHeader title={t('posts.feed.title')} />
        <Notice tone="info" title={t('posts.feed.unavailableTitle')} message={t('posts.feed.unavailableText')} />
      </View>
    );
  }

  const empty = { all: 'emptyAll', friends: 'emptyFriends', public: 'emptyPublic', communities: 'emptyCommunities' } as const;
  return (
    <View style={{ gap: 12 }}>
      <SectionHeader title={t('posts.feed.title')} subtitle={t('posts.feed.subtitle')} />
      <Pressable accessibilityRole="button" accessibilityLabel={t('posts.feed.composePrompt')} onPress={() => router.push(ROUTES.compose())} style={styles.prompt}>
        <Avatar name={name || '?'} size={40} uri={profile.data?.avatarUrl} />
        <View style={styles.promptText}>
          <Text variant="body" tone="muted" numberOfLines={1}>{t('posts.feed.composePrompt')}</Text>
        </View>
        <Icon name="image" size={22} tone="secondary" />
      </Pressable>
      <HorizontalList
        data={SCOPES}
        keyExtractor={(s) => s.scope}
        renderItem={(s) => <Chip label={t(`posts.feed.${s.label}`)} selected={scope === s.scope} onPress={() => setScope(s.scope)} />}
      />
      <PostList
        query={query}
        emptyTitle={t('posts.feed.emptyTitle')}
        emptyDescription={t(`posts.feed.${empty[scope]}`)}
        emptyActionLabel={t('posts.feed.emptyAction')}
        onEmptyAction={() => router.push(ROUTES.compose())}
      />
    </View>
  );
}
