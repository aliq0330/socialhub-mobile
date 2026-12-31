import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Icon, Notice, Text } from '@/shared/components';

import { useReplies } from '../hooks/postQueries';
import type { Post, PostComment } from '../types';

import { CommentItem } from './CommentItem';

interface CommentThreadProps {
  comment: PostComment;
  post: Pick<Post, 'id' | 'mine' | 'author'>;
  /** The id of a top comment that just got a reply from me: its replies open at once. */
  expandId: string | null;
  onReply: (comment: PostComment) => void;
  onEdit: (comment: PostComment) => void;
}

/** A top-level comment with its replies underneath (one level, loaded on request). */
export function CommentThread({ comment, post, expandId, onReply, onEdit }: CommentThreadProps) {
  const t = useT();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (expandId === comment.id) setOpen(true);
  }, [expandId, comment.id]);
  const replies = useReplies(comment.id, open);

  return (
    <View style={{ gap: 12 }}>
      <CommentItem comment={comment} post={post} onReply={onReply} onEdit={onEdit} />
      {comment.replyCount > 0 ? (
        <View style={{ paddingStart: 46, gap: 12 }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 }}>
            <View style={{ width: 22, height: 1, backgroundColor: colors.borderStrong }} />
            <Text variant="captionStrong" tone="secondary">{open ? t('posts.detail.hideReplies') : t('posts.detail.showReplies', { count: comment.replyCount })}</Text>
            <Icon name={open ? 'chevron-up' : 'chevron-down'} size={14} tone="secondary" />
          </Pressable>
          {open ? (
            <>
              {replies.isPending ? <Text variant="caption" tone="muted">{t('posts.detail.loadingReplies')}</Text> : null}
              {replies.isError ? <Notice tone="error" message={replies.error.message} /> : null}
              {replies.data?.replies.map((r) => (
                <CommentItem key={r.id} comment={r} post={post} threadAuthorId={comment.author?.id ?? null} onReply={onReply} onEdit={onEdit} />
              ))}
              {replies.hasNextPage ? (
                <Pressable accessibilityRole="button" onPress={() => void replies.fetchNextPage()} disabled={replies.isFetchingNextPage} style={{ minHeight: 32, justifyContent: 'center' }}>
                  <Text variant="captionStrong" tone="accent">{replies.isFetchingNextPage ? t('posts.feed.loadingMore') : t('posts.detail.loadMoreReplies')}</Text>
                </Pressable>
              ) : null}
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
