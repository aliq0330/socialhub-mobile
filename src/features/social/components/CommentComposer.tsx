import { forwardRef, useEffect, useState } from 'react';
import { Image, Platform, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, IconButton, Notice, Text, withFont, type TextFieldHandle } from '@/shared/components';
import { useKeyboardOpen } from '@/shared/hooks';

import { MAX_COMMENT_CHARS, validateComment } from '../domain/validation';
import { usePostMediaPicker } from '../hooks/usePostMediaPicker';
import type { PickedMedia, PostComment } from '../types';

const createStyles = (t: Theme) => ({
  wrap: { borderTopWidth: 1, borderTopColor: t.colors.border, backgroundColor: t.colors.background, paddingHorizontal: 16, paddingTop: 10, gap: 8 },
  context: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, paddingHorizontal: t.spacing.sm, paddingVertical: t.spacing.xs, borderLeftWidth: 3, borderLeftColor: t.colors.primary, backgroundColor: t.colors.surfaceSecondary, borderRadius: t.radius.sm },
  row: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 8 },
  box: { flex: 1, borderRadius: 22, borderWidth: 1, borderColor: t.colors.border, backgroundColor: t.colors.surface },
  input: { minHeight: 42, maxHeight: 120, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, color: t.colors.text, fontSize: 13, outlineWidth: 0 },
  preview: { width: 72, height: 72, borderRadius: 14, overflow: 'hidden' as const, backgroundColor: t.colors.surface },
  remove: { position: 'absolute' as const, top: 4, right: 4, width: 24, height: 24, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.hud },
});

export type CommentContext = { kind: 'reply'; comment: PostComment } | { kind: 'edit'; comment: PostComment } | null;

interface CommentComposerProps {
  context: CommentContext;
  busy: boolean;
  error: string | null;
  onCancelContext: () => void;
  onSubmit: (text: string, photo: PickedMedia | null) => Promise<boolean>;
}

/** The comment box under a post: text and an optional photo, a reply (with a "replying to" bar) or an edit. Kept until the server accepted it. */
export const CommentComposer = forwardRef<TextFieldHandle, CommentComposerProps>(function CommentComposer({ context, busy, error, onCancelContext, onSubmit }, ref) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardOpen();
  const picker = usePostMediaPicker();
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<PickedMedia | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const contextKey = context ? `${context.kind}:${context.comment.id}` : '';
  const editing = context?.kind === 'edit';

  // Editing fills the box with the old text (the photo stays as it is); a reply or no context starts empty.
  useEffect(() => {
    setText(context?.kind === 'edit' ? context.comment.body : '');
    // `contextKey` stands for the context.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextKey]);

  const invalid = validateComment(text);
  const hasPhoto = editing ? !!context.comment.image : !!photo;
  const blocked = busy || (invalid !== null && !(invalid === 'empty' && hasPhoto));
  const name = context ? (context.comment.author?.displayName ?? context.comment.author?.username ?? '') : '';
  const attach = async () => {
    setProblem(null);
    const picked = await picker.library('photo', 1);
    if (!picked) return;
    if (picked.ok) setPhoto(picked.files[0] ?? null);
    else setProblem(picked.message);
  };
  const submit = async () => {
    if (blocked) return;
    if (await onSubmit(text.trim(), editing ? null : photo)) {
      setText('');
      setPhoto(null);
    }
  };

  return (
    <View style={[styles.wrap, { paddingBottom: keyboard ? 10 : Math.max(insets.bottom, 10) }]}>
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
      {error || problem ? <Notice tone="error" message={error ?? problem ?? ''} /> : null}
      {photo && !editing ? (
        <View style={styles.preview}>
          <Image source={{ uri: photo.uri }} resizeMode="cover" style={{ width: '100%', height: '100%' }} accessibilityIgnoresInvertColors />
          <Pressable accessibilityRole="button" accessibilityLabel={t('posts.compose.removeFile')} onPress={() => setPhoto(null)} style={styles.remove} hitSlop={8}>
            <Icon name="close" size={13} color={colors.onHud} />
          </Pressable>
        </View>
      ) : null}
      <View style={styles.row}>
        <IconButton icon="image" label={t('posts.comment.attach')} disabled={busy || editing} onPress={() => void attach()} />
        <View style={styles.box}>
          <TextInput
            ref={ref}
            style={withFont(styles.input)}
            value={text}
            onChangeText={setText}
            multiline
            // The web's text area is two rows high unless told otherwise.
            numberOfLines={Platform.OS === 'web' ? 1 : undefined}
            maxLength={MAX_COMMENT_CHARS}
            placeholder={context?.kind === 'reply' ? t('posts.comment.replyPlaceholder', { name }) : t('posts.comment.placeholder')}
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel={t('posts.comment.placeholder')}
          />
        </View>
        <IconButton variant="solid" icon="send" busy={busy} disabled={blocked} label={t('posts.comment.send')} onPress={() => void submit()} />
      </View>
    </View>
  );
});
