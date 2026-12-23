import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Share, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { isDemoId } from '@/core/demo';
import { formatAge, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { ReportSheet } from '@/features/moderation';
import { useVenueTypes } from '@/features/venues';
import { ActionMenu, Avatar, Card, HeartBurst, Icon, IconButton, Notice, Text, type MenuAction } from '@/shared/components';
import { useDoubleTap } from '@/shared/hooks';
import { formatCount, formatRelativeTime } from '@/shared/utils';
import { confirmAction } from '@/shared/utils/dialog';
import { tapFeedback } from '@/shared/utils/haptics';

import { errorText, useDeletePost, useEditPost, usePostsUser, useTogglePostLike } from '../hooks/postQueries';
import type { Post } from '../types';

import { EditTextSheet } from './EditTextSheet';
import { MediaGrid } from './MediaGrid';
import { RichText } from './RichText';

const createStyles = (t: Theme) => ({
  header: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, minHeight: 72, paddingVertical: 8 },
  headerText: { flex: 1, minWidth: 0 },
  name: { fontSize: 14, fontWeight: '600' as const },
  sub: { marginTop: 2 },
  content: { gap: 10, marginTop: 4 },
  actions: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, marginTop: 10 },
  action: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 8,
    height: 44,
    paddingHorizontal: 20,
    borderRadius: 22,
    backgroundColor: t.colors.surfaceSecondary,
  },
  actionText: { fontSize: 15, fontWeight: '700' as const, color: t.colors.text },
  spacer: { flex: 1 },
});

const VISIBILITY_ICON = { friends: 'people', community: 'people' } as const;
const VISIBILITY_LABEL = { public: 'posts.compose.visibilityPublic', friends: 'posts.compose.visibilityFriends', community: 'posts.compose.visibilityCommunity' } as const;

interface PostCardProps {
  post: Post;
  /** On the post page: the whole text and every photo are shown, and a single tap does nothing. */
  detail?: boolean;
  /** `feed`: the compact home card (menu on long press instead of a button, photos in a fixed strip). */
  variant?: 'card' | 'feed';
  /** Shown after the time instead of the venue or community (a tag page names the tag). */
  place?: string;
  /** Photos above the text (the posts page of a community). */
  mediaFirst?: boolean;
  /** No like or comment buttons under the text (the tag page's cards). */
  quiet?: boolean;
  /** The comment button (on the post page it focuses the comment box instead of opening the page). */
  onCommentPress?: () => void;
  /** After the post was deleted from its page. */
  onDeleted?: () => void;
}

/**
 * A post: author, text (with tappable #tags and @names), photos or video, like / comment / share, and a menu (edit, delete, report).
 * Double-tapping the text or the files likes it, with a heart that pops over the post.
 */
export function PostCard({ post, detail = false, variant = 'card', place: context, quiet, mediaFirst, onCommentPress, onDeleted }: PostCardProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const venueTypes = useVenueTypes();
  const { live } = usePostsUser();
  const like = useTogglePostLike();
  const del = useDeletePost();
  const edit = useEditPost();
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [burst, setBurst] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (noteTimer.current) clearTimeout(noteTimer.current);
  }, []);

  const name = post.author.displayName ?? post.author.username ?? t('posts.card.unknownAuthor');
  const link = Linking.createURL(`post/${post.id}`);
  const feed = variant === 'feed' && !detail;
  const place = context ?? (post.community ? post.community.name : venueTypes.find((v) => v.definition.id === post.venueId)?.definition.name);
  const where = [isDemoId(post.author.id) ? t('common.demo.account') : null, detail ? formatRelativeTime(post.createdAt) : formatAge(post.createdAt), place, post.editedAt ? t('posts.card.edited') : null].filter(Boolean).join(' · ');
  const openPost = () => router.push(ROUTES.post(post.id));
  const openAuthor = () => post.author.username && router.push(ROUTES.user(post.author.username));

  const toggleLike = () => {
    setProblem(null);
    like.mutate({ id: post.id, liked: !post.likedByMe }, { onError: (e) => setProblem(errorText(e, t('messages.errors.unknown'))) });
  };
  // Double tap: like (never unlike), with the heart. A single tap opens the post page when this is a feed card.
  const likeByTap = () => {
    tapFeedback();
    setBurst((n) => n + 1);
    if (!post.likedByMe && !like.isPending) toggleLike();
  };
  const onTap = useDoubleTap(likeByTap, detail ? undefined : openPost);

  const flash = (text: string) => {
    setNote(text);
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(null), 2500);
  };
  const share = async () => {
    const message = t('posts.card.shareMessage', { name, link });
    try {
      if (Platform.OS === 'web') {
        await Clipboard.setStringAsync(link);
        flash(t('posts.card.linkCopied'));
      } else {
        await Share.share({ message });
      }
    } catch {
      // The person closed the share sheet.
    }
  };
  const copyLink = async () => {
    await Clipboard.setStringAsync(link);
    flash(t('posts.card.linkCopied'));
  };
  const askDelete = (asStaff = false) =>
    confirmAction({
      title: t('posts.card.deleteTitle'),
      message: asStaff ? t('posts.card.removeStaffText') : t('posts.card.deleteText'),
      confirmLabel: t('posts.card.deleteConfirm'),
      cancelLabel: t('posts.card.cancel'),
      destructive: true,
      onConfirm: () => del.mutate(post.id, { onSuccess: () => onDeleted?.(), onError: (e) => setProblem(errorText(e, t('messages.errors.unknown'))) }),
    });

  const actions: MenuAction[] = [
    { key: 'share', label: t('posts.card.shareAction'), icon: 'share', onPress: () => void share() },
    { key: 'copy', label: t('posts.card.copyLink'), icon: 'copy-outline', onPress: () => void copyLink() },
    ...(post.mine
      ? [
          { key: 'edit', label: t('posts.card.edit'), icon: 'pen' as const, onPress: () => setEditing(true) },
          { key: 'delete', label: t('posts.card.delete'), icon: 'trash' as const, danger: true, onPress: () => askDelete() },
        ]
      : [
          ...(live ? [{ key: 'report', label: t('posts.card.report'), icon: 'flag' as const, danger: true, onPress: () => setReporting(true) }] : []),
          ...(post.canModerate ? [{ key: 'remove', label: t('posts.card.removeStaff'), icon: 'trash' as const, danger: true, onPress: () => askDelete(true) }] : []),
        ]),
  ];

  const menuAction = { name: 'menu', label: t('posts.card.more') };
  const inner = (
    <>
      <Pressable
        accessible={false}
        onLongPress={() => setMenu(true)}
        accessibilityActions={[menuAction]}
        onAccessibilityAction={() => setMenu(true)}
        style={styles.header}
      >
        <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={openAuthor} onLongPress={() => setMenu(true)}>
          <Avatar name={name} userId={post.author.id} size={feed ? 40 : 44} uri={post.author.avatarUrl} />
        </Pressable>
        <Pressable style={styles.headerText} onPress={openAuthor} onLongPress={() => setMenu(true)} accessibilityRole="button" accessibilityActions={[menuAction]} onAccessibilityAction={() => setMenu(true)}>
          <Text variant="bodyStrong" numberOfLines={1} style={styles.name}>{name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {post.visibility !== 'public' && !mediaFirst ? (
              <View accessible accessibilityLabel={t(VISIBILITY_LABEL[post.visibility])} style={styles.sub}>
                <Icon name={VISIBILITY_ICON[post.visibility]} size={13} tone="muted" />
              </View>
            ) : null}
            <Text variant="caption" tone="secondary" numberOfLines={1} style={[styles.sub, { flexShrink: 1 }]}>{where}</Text>
          </View>
        </Pressable>
        {feed ? null : <IconButton icon="more" label={t('posts.card.more')} onPress={() => setMenu(true)} />}
      </Pressable>

      <Pressable onPress={onTap} onLongPress={() => setMenu(true)} accessibilityHint={t('posts.card.doubleTapHint')} style={[styles.content, detail && { gap: 12, marginTop: 12 }]}>
        {post.body && !mediaFirst ? <RichText text={post.body} numberOfLines={detail ? undefined : 12} style={detail ? { fontSize: 15, lineHeight: 22 } : undefined} /> : null}
        {post.media.length > 0 ? <MediaGrid media={post.media} onDoubleTap={detail ? likeByTap : undefined} full={detail} postId={post.id} height={detail ? 230 : mediaFirst ? 200 : feed ? 190 : undefined} /> : null}
        {post.body && mediaFirst ? <RichText text={post.body} numberOfLines={12} /> : null}
        <HeartBurst burst={burst} />
      </Pressable>

      {quiet ? null : (
      <View style={[styles.actions, detail && { marginTop: 12 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: post.likedByMe }}
          accessibilityLabel={post.likedByMe ? t('posts.card.unlike') : t('posts.card.like')}
          onPress={toggleLike}
          style={styles.action}
        >
          <Icon name="heart" size={20} color={post.likedByMe ? colors.primaryInk : colors.text} filled={post.likedByMe} />
          <Text style={[styles.actionText, post.likedByMe && { color: colors.primaryInk }]} accessibilityLabel={t('posts.card.likesCount', { count: post.likeCount })}>
            {detail ? t('posts.card.likesCount', { count: post.likeCount }) : formatCount(post.likeCount)}
          </Text>
        </Pressable>
        {detail ? (
          <Pressable accessibilityRole="button" onPress={() => void share()} style={styles.action}>
            <Icon name="send" size={20} color={colors.text} />
            <Text style={styles.actionText}>{t('posts.card.shareAction')}</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel={t('posts.card.comment')} onPress={onCommentPress ?? openPost} style={styles.action}>
            <Icon name="chatbubble-outline" size={20} color={colors.text} />
            <Text style={styles.actionText}>{t('posts.card.comments', { count: post.commentCount })}</Text>
          </Pressable>
        )}
      </View>
      )}
      {note ? <Text variant="caption" tone="accent" accessibilityLiveRegion="polite">{note}</Text> : null}
      {problem ? <Notice tone="error" message={problem} /> : null}

      <ActionMenu visible={menu} title={t('posts.card.menuTitle')} actions={actions} onClose={() => setMenu(false)} />
      {post.mine ? (
        <EditTextSheet
          visible={editing}
          title={t('posts.card.editTitle')}
          label={t('posts.card.editLabel')}
          helper={post.media.length > 0 ? t('posts.card.editHelper') : undefined}
          initial={post.body}
          maxLength={2000}
          allowEmpty={post.media.length > 0}
          saveLabel={t('posts.card.save')}
          busy={edit.isPending}
          error={edit.isError ? edit.error.message : null}
          onClose={() => {
            setEditing(false);
            edit.reset();
          }}
          onSave={(body) => edit.mutate({ id: post.id, body }, { onSuccess: () => setEditing(false) })}
        />
      ) : (
        <ReportSheet visible={reporting} onClose={() => setReporting(false)} targetKind="post" targetId={post.id} contextId={post.community?.id} />
      )}
    </>
  );
  // On its own page the post is the page itself; in lists it is a card.
  return detail ? <View>{inner}</View> : <Card style={{ padding: quiet ? 16 : 14 }}>{inner}</Card>;
}
