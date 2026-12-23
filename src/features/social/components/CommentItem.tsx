import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { isDemoId } from '@/core/demo';
import { formatAge, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { ReportSheet } from '@/features/moderation';
import { ActionMenu, Avatar, HeartBurst, Icon, Notice, Text, type MenuAction } from '@/shared/components';
import { useDoubleTap } from '@/shared/hooks';
import { formatCount } from '@/shared/utils';
import { confirmAction } from '@/shared/utils/dialog';
import { tapFeedback } from '@/shared/utils/haptics';

import { errorText, mediaKey, useDeleteComment, useMediaUrls, usePostsUser, useToggleCommentLike } from '../hooks/postQueries';
import type { Post, PostComment } from '../types';

import { RichText } from './RichText';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, gap: 10 },
  body: { flex: 1, minWidth: 0, gap: 4 },
  bubble: { userSelect: 'none' as const, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, backgroundColor: t.colors.surface, gap: 2 },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4, flexWrap: 'wrap' as const },
  name: { fontSize: 12, lineHeight: 16, fontWeight: '700' as const },
  time: { fontSize: 12, lineHeight: 16 },
  text: { fontSize: 13, lineHeight: 19 },
  photo: { marginTop: 6, width: '100%' as const, height: 160, borderRadius: 14, overflow: 'hidden' as const, backgroundColor: t.colors.surfaceSecondary },
  actions: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 18, marginLeft: 14 },
  action: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5, minHeight: 28 },
});

interface CommentItemProps {
  comment: PostComment;
  post: Pick<Post, 'id' | 'mine' | 'author'>;
  /** The author of the thread's top comment, so a reply to someone else says whom it answers. */
  threadAuthorId?: string | null;
  onReply: (comment: PostComment) => void;
  onEdit: (comment: PostComment) => void;
}

/** One comment or reply as a bubble: like and reply are under it, a double tap likes it, a long press (or "…") opens its menu. */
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
  const [burst, setBurst] = useState(0);
  // A double tap only ever likes; it never takes the like back.
  const tap = useDoubleTap(() => {
    if (comment.deleted) return;
    setBurst((n) => n + 1);
    if (!comment.likedByMe) toggleLike();
    else tapFeedback();
  });

  const reply = comment.parentId !== null;
  const size = reply ? 28 : 36;
  const urls = useMediaUrls(comment.image ? [comment.image] : []);
  const photo = comment.image ? urls[mediaKey(comment.image)] : undefined;
  const name = comment.author ? (comment.author.displayName ?? comment.author.username ?? t('posts.card.unknownAuthor')) : t('posts.comment.deletedAccount');
  const answered = comment.replyTo && comment.replyTo.id !== threadAuthorId ? (comment.replyTo.displayName ?? comment.replyTo.username) : null;
  const isPostAuthor = !!comment.author && comment.author.id === post.author.id;
  const openAuthor = () => comment.author?.username && router.push(ROUTES.user(comment.author.username));

  function toggleLike() {
    tapFeedback();
    setProblem(null);
    like.mutate({ id: comment.id, liked: !comment.likedByMe }, { onError: (e) => setProblem(errorText(e, t('messages.errors.unknown'))) });
  }

  if (comment.deleted) {
    return (
      <View style={styles.row}>
        <View style={{ width: size }} />
        <Text variant="caption" tone="muted" style={{ flex: 1, fontStyle: 'italic' }}>{t('posts.comment.deleted')}</Text>
      </View>
    );
  }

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
    { key: 'like', label: comment.likedByMe ? t('posts.comment.unlike') : t('posts.comment.like'), icon: 'heart' as const, onPress: toggleLike },
    { key: 'reply', label: t('posts.comment.reply'), icon: 'chatbubble-outline' as const, onPress: () => onReply(comment) },
    ...(comment.mine ? [{ key: 'edit', label: t('posts.comment.edit'), icon: 'pen' as const, onPress: () => onEdit(comment) }] : []),
    ...(comment.mine || post.mine ? [{ key: 'delete', label: t('posts.comment.delete'), icon: 'trash' as const, danger: true, onPress: () => askDelete() }] : []),
    ...(!comment.mine && live ? [{ key: 'report', label: t('posts.comment.report'), icon: 'flag' as const, danger: true, onPress: () => setReporting(true) }] : []),
    ...(!comment.mine && !post.mine && comment.canModerate ? [{ key: 'remove', label: t('posts.comment.removeStaff'), icon: 'trash' as const, danger: true, onPress: () => askDelete(true) }] : []),
  ];

  return (
    <View style={styles.row}>
      <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={openAuthor}>
        <Avatar name={name} userId={comment.author?.id} size={size} uri={comment.author?.avatarUrl} />
      </Pressable>
      <View style={styles.body}>
        <Pressable
          style={styles.bubble}
          onPress={tap}
          onLongPress={() => {
            tapFeedback('medium');
            setMenu(true);
          }}
          delayLongPress={220}
          accessible={false}
          accessibilityActions={actions.map((x) => ({ name: x.key, label: x.label }))}
          onAccessibilityAction={(event) => actions.find((x) => x.key === event.nativeEvent.actionName)?.onPress()}
        >
          <View style={styles.head}>
            <Pressable onPress={openAuthor}>
              <Text variant="captionStrong" numberOfLines={1} style={styles.name}>{name}</Text>
            </Pressable>
            <Text variant="caption" tone="secondary" style={styles.time}>
              {'· '}
              {formatAge(comment.createdAt)}
              {isDemoId(comment.author?.id) ? ` · ${t('common.demo.account')}` : ''}
              {isPostAuthor ? ` · ${t('posts.comment.authorBadge')}` : ''}
              {comment.editedAt ? ` · ${t('posts.comment.edited')}` : ''}
            </Text>
          </View>
          {answered ? <Text variant="caption" tone="accent">{t('posts.comment.replyToMention', { name: answered })}</Text> : null}
          {comment.body ? <RichText text={comment.body} style={styles.text} /> : null}
          {comment.image ? (
            <View style={styles.photo}>
              {photo ? <Image source={{ uri: photo }} resizeMode="cover" style={{ width: '100%', height: '100%' }} accessibilityLabel={t('posts.comment.photo')} accessibilityIgnoresInvertColors /> : null}
            </View>
          ) : null}
          <HeartBurst burst={burst} size={44} />
        </Pressable>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: comment.likedByMe }} accessibilityLabel={comment.likedByMe ? t('posts.comment.unlike') : t('posts.comment.like')} onPress={toggleLike} style={styles.action} hitSlop={8}>
            <Icon name="heart" size={17} color={comment.likedByMe ? colors.primaryInk : colors.textSecondary} filled={comment.likedByMe} />
            {comment.likeCount > 0 ? <Text variant="captionStrong" tone="secondary">{formatCount(comment.likeCount)}</Text> : null}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('posts.comment.reply')} onPress={() => onReply(comment)} style={styles.action} hitSlop={8}>
            <Icon name="reply" size={17} color={colors.textSecondary} />
            <Text variant="captionStrong" tone="secondary">{t('posts.comment.reply')}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('posts.comment.menuTitle')} onPress={() => setMenu(true)} style={styles.action} hitSlop={8}>
            <Icon name="more" size={17} color={colors.textSecondary} />
          </Pressable>
        </View>
        {problem ? <Notice tone="error" message={problem} /> : null}
      </View>
      <ActionMenu visible={menu} title={t('posts.comment.menuTitle')} actions={actions} onClose={() => setMenu(false)} />
      {!comment.mine ? <ReportSheet visible={reporting} onClose={() => setReporting(false)} targetKind="comment" targetId={comment.id} /> : null}
    </View>
  );
}
