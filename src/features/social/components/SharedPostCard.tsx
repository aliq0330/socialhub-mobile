import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { ShareCard, SHARE_CARD_WIDTH, type ChatShare } from '@/features/chat/public';
import { Icon, Photo } from '@/shared/components';

import { errorCode, mediaKey, useMediaUrls, usePost } from '../hooks/postQueries';

/** A post inside a chat. It is asked for as the person who looks: who may not see the post reads only that, not whose it is. */
export function SharedPostCard({ share }: { share: Extract<ChatShare, { kind: 'post' }> }) {
  const t = useT();
  const query = usePost(share.id);
  const post = query.data;
  const first = post?.media[0];
  const photo = first?.kind === 'image' ? first : undefined;
  const urls = useMediaUrls(photo ? [photo] : [], true);
  const url = photo ? urls[mediaKey(photo)] : undefined;

  if (query.isError && !post) {
    const closed = errorCode(query.error) === 'not_found';
    return (
      <ShareCard
        picture={<Symbol icon={closed ? 'lock' : 'image'} />}
        title={closed ? t('posts.shared.closed') : t('posts.detail.title')}
        lines={[closed ? t('posts.detail.notFoundText') : query.error.message]}
        action={closed ? undefined : { label: t('common.shared.tryAgain'), onPress: () => void query.refetch() }}
      />
    );
  }
  return (
    <ShareCard
      picture={first ? url ? <Photo source={{ uri: url }} style={{ width: SHARE_CARD_WIDTH, height: 124 }} accessibilityLabel={t('posts.card.media')} /> : <Symbol icon={first.kind === 'video' ? 'play' : 'image'} /> : undefined}
      title={post ? (post.author.displayName ?? post.author.username ?? t('posts.card.unknownAuthor')) : t('posts.detail.title')}
      lines={[post?.body]}
      action={{ label: t('posts.card.openPost'), onPress: () => router.push(ROUTES.post(share.id)) }}
    />
  );
}

function Symbol({ icon }: { icon: 'lock' | 'image' | 'play' }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceSecondary }}>
      <Icon name={icon} size={34} tone="secondary" />
    </View>
  );
}
