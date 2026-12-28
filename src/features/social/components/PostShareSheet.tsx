import * as Linking from 'expo-linking';

import { useT } from '@/core/i18n';
import { ShareSheet } from '@/features/chat/public';

import { mediaKey, useMediaUrls } from '../hooks/postQueries';
import type { Post } from '../types';

export const postLink = (postId: string): string => Linking.createURL(`post/${postId}`);

/** The share sheet of a post, wherever the post is shown. */
export function PostShareSheet({ post, visible, onClose }: { post: Post; visible: boolean; onClose(): void }) {
  const t = useT();
  const photo = post.media.find((m) => m.kind === 'image');
  const urls = useMediaUrls(visible && photo ? [photo] : [], true);
  const url = photo ? urls[mediaKey(photo)] : undefined;
  const name = post.author.displayName ?? post.author.username ?? t('posts.card.unknownAuthor');
  const link = postLink(post.id);
  return (
    <ShareSheet
      visible={visible}
      onClose={onClose}
      share={{ kind: 'post', id: post.id }}
      text={t('posts.card.chatText')}
      preview={{ title: name, text: post.body || t('posts.card.media'), image: url ? { uri: url } : null }}
      outside={{ message: t('posts.card.shareMessage', { name, link }), link }}
    />
  );
}
