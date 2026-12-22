import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { newId } from '@/shared/utils/id';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { ActionMenu, Button, EmptyState, ErrorState, GlassBackdrop, LoadingState, Notice, Text, type TextFieldHandle } from '@/shared/components';

import { CommentComposer, type CommentContext } from '../components/CommentComposer';
import { CommentThread } from '../components/CommentThread';
import { PostCard } from '../components/PostCard';
import { useAddComment, useComments, useEditComment, usePost } from '../hooks/postQueries';
import { postsService } from '../services';
import type { CommentSort, PickedMedia, PostComment } from '../types';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  list: { paddingHorizontal: t.layout.screenPadding, paddingBottom: t.spacing.xl, gap: 12 },
  head: { gap: 12 },
});

/** One post with its comments: sort, replies, likes on comments, and the comment box at the bottom. */
export function PostDetailScreen({ postId }: { postId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const post = usePost(postId);
  const [sort, setSort] = useState<CommentSort>('popular');
  const comments = useComments(postId, sort);
  const add = useAddComment(postId);
  const edit = useEditComment();
  const [context, setContext] = useState<CommentContext>(null);
  const [expandId, setExpandId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<TextFieldHandle>(null);
  // One id per comment being written, so a retry after a lost answer cannot post it twice.
  const draftId = useRef(newId());

  const onReply = useCallback((c: PostComment) => {
    setContext({ kind: 'reply', comment: c });
    input.current?.focus();
  }, []);
  const onEdit = useCallback((c: PostComment) => {
    setContext({ kind: 'edit', comment: c });
    input.current?.focus();
  }, []);

  const [sorting, setSorting] = useState(false);
  const submit = async (text: string, photo: PickedMedia | null): Promise<boolean> => {
    setError(null);
    try {
      if (context?.kind === 'edit') {
        await edit.mutateAsync({ id: context.comment.id, body: text });
      } else {
        const parent = context?.kind === 'reply' ? context.comment : null;
        const top = parent ? (parent.parentId ?? parent.id) : null;
        await add.mutateAsync({ id: draftId.current, body: text, parentId: parent ? parent.id : null, file: photo });
        draftId.current = newId();
        if (top) setExpandId(top);
        else if (sort === 'oldest') void comments.fetchNextPage();
      }
      setContext(null);
      return true;
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t('messages.errors.unknown'));
      return false;
    }
  };

  if (postsService.source === 'unavailable') {
    return (
      <View style={styles.root}>
        <View style={{ padding: 20 }}>
          <Notice tone="info" title={t('posts.feed.unavailableTitle')} message={t('posts.feed.unavailableText')} />
        </View>
      </View>
    );
  }
  if (post.isPending) return <View style={[styles.root, { padding: 20 }]}><LoadingState layout="list" count={2} /></View>;
  if (post.isError) {
    return (
      <View style={[styles.root, { padding: 20 }]}>
        <EmptyState icon="newspaper-outline" title={t('posts.detail.notFoundTitle')} description={t('posts.detail.notFoundText')} actionLabel={t('common.shared.back')} onAction={() => (router.canGoBack() ? router.back() : router.replace(ROUTES.home))} />
      </View>
    );
  }

  const p = post.data;
  const header = (
    <View style={styles.head}>
      <PostCard post={p} detail onCommentPress={() => input.current?.focus()} onDeleted={() => (router.canGoBack() ? router.back() : router.replace(ROUTES.home))} />
      <Pressable accessibilityRole="button" accessibilityHint={t('posts.detail.sortLabel')} onPress={() => setSorting(true)} style={{ marginTop: 6 }}>
        <Text variant="subheading" accessibilityRole="header">{t('posts.card.comments', { count: p.commentCount })}</Text>
      </Pressable>
    </View>
  );

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + 44 : 0}>
      <GlassBackdrop />
      <FlatList
        data={comments.data?.comments ?? []}
        keyExtractor={(c) => c.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        renderItem={({ item }) => <CommentThread comment={item} post={p} expandId={expandId} onReply={onReply} onEdit={onEdit} />}
        ListEmptyComponent={
          comments.isPending ? (
            <LoadingState layout="list" count={2} />
          ) : comments.isError ? (
            <ErrorState message={comments.error.message} onRetry={() => void comments.refetch()} />
          ) : (
            <EmptyState icon="chatbubble-outline" title={t('posts.detail.noCommentsTitle')} description={t('posts.detail.noCommentsText')} />
          )
        }
        ListFooterComponent={
          <>
            {comments.hasNextPage ? (
              <Button
              label={comments.isFetchingNextPage ? t('posts.feed.loadingMore') : t('posts.detail.loadMoreComments')}
              variant="secondary"
              fullWidth
              loading={comments.isFetchingNextPage}
              onPress={() => void comments.fetchNextPage()}
              />
            ) : null}
          </>
        }
        refreshing={post.isRefetching}
        onRefresh={() => {
          void post.refetch();
          void comments.refetch();
        }}
      />
      <CommentComposer
        ref={input}
        context={context}
        busy={add.isPending || edit.isPending}
        error={error}
        onCancelContext={() => {
          setContext(null);
          setError(null);
        }}
        onSubmit={submit}
      />
      <ActionMenu
        visible={sorting}
        title={t('posts.detail.sortLabel')}
        onClose={() => setSorting(false)}
        actions={(['popular', 'newest', 'oldest'] as const).map((value) => ({
          key: value,
          label: { popular: t('posts.detail.sortPopular'), newest: t('posts.detail.sortNewest'), oldest: t('posts.detail.sortOldest') }[value],
          selected: sort === value,
          onPress: () => setSort(value),
        }))}
      />
    </KeyboardAvoidingView>
  );
}
