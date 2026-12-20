import { forwardRef, useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { GlassSurface, Icon, IconButton, Notice, Text, type TextFieldHandle } from '@/shared/components';

import { MAX_COMMENT_CHARS, validateComment } from '../domain/validation';
import type { PostComment } from '../types';

const createStyles = (t: Theme) => ({
  wrap: { borderTopWidth: 1, borderTopColor: t.colors.border, backgroundColor: t.colors.background, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 10, gap: t.spacing.xs },
  context: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, paddingHorizontal: t.spacing.sm, paddingVertical: t.spacing.xs, borderLeftWidth: 3, borderLeftColor: t.colors.primary, backgroundColor: t.colors.surfaceSecondary, borderRadius: t.radius.sm },
  row: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 8 },
  input: { minHeight: 44, maxHeight: 120, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, color: t.colors.text, fontSize: 15 },
});

export type CommentContext = { kind: 'reply'; comment: PostComment } | { kind: 'edit'; comment: PostComment } | null;

interface CommentComposerProps {
  context: CommentContext;
  busy: boolean;
  error: string | null;
  onCancelContext: () => void;
  onSubmit: (text: string) => Promise<boolean>;
}

/** The comment box under a post: new comment, reply (with a "replying to" bar) or edit. The text is kept until the server accepted it. */
export const CommentComposer = forwardRef<TextFieldHandle, CommentComposerProps>(function CommentComposer({ context, busy, error, onCancelContext, onSubmit }, ref) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const contextKey = context ? `${context.kind}:${context.comment.id}` : '';

  // Editing fills the box with the old text; a reply or no context starts empty.
  useEffect(() => {
    setText(context?.kind === 'edit' ? context.comment.body : '');
    // `contextKey` stands for the context.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextKey]);

  const problem = validateComment(text);
  const name = context ? (context.comment.author?.displayName ?? context.comment.author?.username ?? '') : '';
  const submit = async () => {
    if (problem || busy) return;
    if (await onSubmit(text.trim())) setText('');
  };

  return (
    <View style={styles.wrap}>
      {context ? (
        <View style={styles.context}>
          <Text variant="caption" tone="secondary" numberOfLines={1} style={{ flex: 1 }}>
            {context.kind === 'reply' ? t('posts.comment.replyingTo', { name }) : t('posts.comment.editing')}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('posts.comment.cancelContext')} onPress={onCancelContext} hitSlop={8}>
            <Icon name="close" size={16} tone="secondary" />
          </Pressable>
        </View>
      ) : null}
      {error ? <Notice tone="error" message={error} /> : null}
      <View style={styles.row}>
        <GlassSurface radius={22} style={{ flex: 1 }}>
        <TextInput
          ref={ref}
          style={styles.input}
          value={text}
          onChangeText={setText}
          multiline
          maxLength={MAX_COMMENT_CHARS}
          placeholder={context?.kind === 'reply' ? t('posts.comment.replyPlaceholder', { name }) : t('posts.comment.placeholder')}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={t('posts.comment.placeholder')}
        />
        </GlassSurface>
        <IconButton variant="solid" shape="round" icon="send" busy={busy} disabled={problem !== null} label={t('posts.comment.send')} onPress={() => void submit()} />
      </View>
    </View>
  );
});
