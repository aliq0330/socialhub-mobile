import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { newId } from '@/shared/utils/id';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, EmptyState, ErrorState, LoadingState, Notice, Segmented, Text, type TextFieldHandle } from '@/shared/components';

import { CommentComposer, type CommentContext } from '../components/CommentComposer';
import { CommentThread } from '../components/CommentThread';
import { PostCard } from '../components/PostCard';
import { useAddComment, useComments, useEditComment, usePost } from '../hooks/postQueries';
import { postsService } from '../services';
import type { CommentSort, PostComment } from '../types';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  list: { paddingHorizontal: t.layout.screenPadding, paddingTop: t.spacing.sm, paddingBottom: t.spacing.xl, gap: t.spacing.lg },
  head: { gap: t.spacing.lg, paddingBottom: t.spacing.sm },
  commentsHead: { gap: t.spacing.md },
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

  const submit = async (text: string): Promise<boolean> => {
    setError(null);
    try {
      if (context?.kind === 'edit') {
        await edit.mutateAsync({ id: context.comment.id, body: text });
      } else {
        const parent = context?.kind === 'reply' ? context.comment : null;
        const top = parent ? (parent.parentId ?? parent.id) : null;
        await add.mutateAsync({ id: draftId.current, body: text, parentId: parent ? parent.id : null });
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
      <View style={styles.commentsHead}>
        <Text variant="subheading" accessibilityRole="header">{t('posts.detail.commentsTitle')} · {p.commentCount}</Text>
        <Segmented
          accessibilityLabel={t('posts.detail.sortLabel')}
          options={[
            { value: 'popular', label: t('posts.detail.sortPopular') },
            { value: 'newest', label: t('posts.detail.sortNewest') },
            { value: 'oldest', label: t('posts.detail.sortOldest') },
          ]}
          value={sort}
          onChange={setSort}
        />
      </View>
    </View>
  );

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + 44 : 0}>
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
    </KeyboardAvoidingView>
  );
}
