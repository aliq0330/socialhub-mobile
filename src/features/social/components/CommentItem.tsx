import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { ReportSheet } from '@/features/moderation';
import { ActionMenu, Avatar, Badge, Icon, Notice, Text, type MenuAction } from '@/shared/components';
import { formatCount, formatRelativeTime } from '@/shared/utils';
import { confirmAction } from '@/shared/utils/dialog';

import { errorText, useDeleteComment, usePostsUser, useToggleCommentLike } from '../hooks/postQueries';
import type { Post, PostComment } from '../types';

import { RichText } from './RichText';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, gap: t.spacing.md },
  body: { flex: 1, minWidth: 0, gap: 2 },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const },
  foot: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.lg, paddingTop: t.spacing.xs },
  footItem: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5, minHeight: 32 },
});

interface CommentItemProps {
  comment: PostComment;
  post: Pick<Post, 'id' | 'mine' | 'author'>;
  /** The author of the thread's top comment, so a reply to someone else says whom it answers. */
  threadAuthorId?: string | null;
  onReply: (comment: PostComment) => void;
  onEdit: (comment: PostComment) => void;
}

/** One comment or reply: author, text, like, reply, and a menu (edit, delete, report). */
export function CommentItem({ comment, post, threadAuthorId, onReply, onEdit }: CommentItemProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const { live } = usePostsUser();
  const like = useToggleCommentLike();
  const del = useDeleteComment(post.id);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const reply = comment.parentId !== null;
  const size = reply ? 28 : 34;
  const name = comment.author ? (comment.author.displayName ?? comment.author.username ?? t('posts.card.unknownAuthor')) : t('posts.comment.deletedAccount');
  const answered = comment.replyTo && comment.replyTo.id !== threadAuthorId ? (comment.replyTo.displayName ?? comment.replyTo.username) : null;
  const isPostAuthor = !!comment.author && comment.author.id === post.author.id;
  const openAuthor = () => comment.author?.username && router.push(ROUTES.user(comment.author.username));

  if (comment.deleted) {
    return (
      <View style={styles.row}>
        <View style={{ width: size }} />
        <Text variant="caption" tone="muted" style={{ flex: 1, fontStyle: 'italic' }}>{t('posts.comment.deleted')}</Text>
      </View>
    );
  }

  const toggleLike = () => {
    setProblem(null);
    like.mutate({ id: comment.id, liked: !comment.likedByMe }, { onError: (e) => setProblem(errorText(e, t('messages.errors.unknown'))) });
  };
  const askDelete = (asStaff = false) =>
    confirmAction({
      title: t('posts.comment.deleteTitle'),
      message: asStaff ? t('posts.comment.removeStaffText') : t('posts.comment.deleteText'),
      confirmLabel: t('posts.comment.deleteConfirm'),
      cancelLabel: t('posts.card.cancel'),
      destructive: true,
      onConfirm: () => del.mutate(comment.id, { onError: (e) => setProblem(errorText(e, t('messages.errors.unknown'))) }),
    });

  const actions: MenuAction[] = [
    ...(comment.mine ? [{ key: 'edit', label: t('posts.comment.edit'), icon: 'pen' as const, onPress: () => onEdit(comment) }] : []),
    ...(comment.mine || post.mine ? [{ key: 'delete', label: t('posts.comment.delete'), icon: 'trash' as const, danger: true, onPress: () => askDelete() }] : []),
    ...(!comment.mine && live ? [{ key: 'report', label: t('posts.comment.report'), icon: 'flag' as const, danger: true, onPress: () => setReporting(true) }] : []),
    ...(!comment.mine && !post.mine && comment.canModerate ? [{ key: 'remove', label: t('posts.comment.removeStaff'), icon: 'trash' as const, danger: true, onPress: () => askDelete(true) }] : []),
  ];

  return (
    <View style={styles.row}>
      <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={openAuthor}>
        <Avatar name={name} size={size} uri={comment.author?.avatarUrl} />
      </Pressable>
      <View style={styles.body}>
        <View style={styles.head}>
          <Pressable onPress={openAuthor}>
            <Text variant="captionStrong" numberOfLines={1}>{name}</Text>
          </Pressable>
          {isPostAuthor ? <Badge label={t('posts.comment.authorBadge')} /> : null}
          <Text variant="caption" tone="muted">
            {formatRelativeTime(comment.createdAt)}
            {comment.editedAt ? ` · ${t('posts.comment.edited')}` : ''}
          </Text>
        </View>
        {answered ? <Text variant="caption" tone="accent">{t('posts.comment.replyToMention', { name: answered })}</Text> : null}
        <RichText text={comment.body} />
        <View style={styles.foot}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: comment.likedByMe }}
            accessibilityLabel={comment.likedByMe ? t('posts.comment.unlike') : t('posts.comment.like')}
            onPress={toggleLike}
            style={styles.footItem}
            hitSlop={6}
          >
            <Icon name="heart" size={17} color={comment.likedByMe ? colors.primary : colors.textSecondary} filled={comment.likedByMe} />
            {comment.likeCount > 0 ? <Text variant="captionStrong" tone={comment.likedByMe ? 'accent' : 'secondary'}>{formatCount(comment.likeCount)}</Text> : null}
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => onReply(comment)} style={styles.footItem} hitSlop={6}>
            <Text variant="captionStrong" tone="secondary">{t('posts.comment.reply')}</Text>
          </Pressable>
          {actions.length > 0 ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('posts.card.more')} onPress={() => setMenu(true)} style={styles.footItem} hitSlop={6}>
              <Icon name="more" size={18} tone="muted" />
            </Pressable>
          ) : null}
        </View>
        {problem ? <Notice tone="error" message={problem} /> : null}
      </View>
      <ActionMenu visible={menu} title={t('posts.comment.menuTitle')} actions={actions} onClose={() => setMenu(false)} />
      {!comment.mine ? <ReportSheet visible={reporting} onClose={() => setReporting(false)} targetKind="comment" targetId={comment.id} targetName={name} /> : null}
    </View>
  );
}
