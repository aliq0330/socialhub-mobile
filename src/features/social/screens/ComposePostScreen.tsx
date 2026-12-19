import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useMyProfile } from '@/features/account/public';
import { ActionMenu, Avatar, Button, Check, Chip, Icon, Notice, ProgressBar, Segmented, Text } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { MAX_POST_CHARS, acceptPicked, mediaKind, validateDraft, type PickProblem } from '../domain/validation';
import { useMyPostCommunities, usePostsUser, usePublishPost } from '../hooks/postQueries';
import { usePostMediaPicker } from '../hooks/usePostMediaPicker';
import { postsService } from '../services';
import type { PickedMedia, PostVisibility } from '../types';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  content: { padding: t.layout.screenPadding, gap: t.spacing.lg, paddingBottom: t.spacing.xxxl },
  author: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md },
  input: { minHeight: 140, textAlignVertical: 'top' as const, color: t.colors.text, fontSize: 17, lineHeight: 24, paddingVertical: t.spacing.sm },
  tools: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  thumbs: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  thumb: { width: 92, height: 92, borderRadius: t.radius.md, overflow: 'hidden' as const, backgroundColor: t.colors.surfaceSecondary, alignItems: 'center' as const, justifyContent: 'center' as const },
  remove: { position: 'absolute' as const, top: 4, right: 4, width: 26, height: 26, borderRadius: 13, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.hud },
  section: { gap: t.spacing.sm },
  radio: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md, paddingVertical: t.spacing.sm, minHeight: 44 },
  bar: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const },
});

const PROBLEM_KEY: Record<PickProblem, 'unsupportedType' | 'imageTooLarge' | 'emptyFile' | 'tooMany' | 'mixedMedia'> = {
  unsupported_type: 'unsupportedType',
  file_too_large: 'imageTooLarge',
  empty_file: 'emptyFile',
  too_many_files: 'tooMany',
  mixed_media: 'mixedMedia',
};

/** Writes a post: text, up to four photos or one video, and who may see it (public, friends, or one of my communities). */
export function ComposePostScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ community?: string; pick?: string }>();
  const profile = useMyProfile();
  const { live } = usePostsUser();
  const picker = usePostMediaPicker();
  const publish = usePublishPost();
  const communities = useMyPostCommunities(live);

  const [body, setBody] = useState('');
  const [files, setFiles] = useState<PickedMedia[]>([]);
  const [visibility, setVisibility] = useState<PostVisibility>(params.community ? 'community' : 'friends');
  const [communityId, setCommunityId] = useState<string | null>(params.community ?? null);
  const [problem, setProblem] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const dirty = body.trim() !== '' || files.length > 0;
  const name = profile.data?.displayName ?? profile.data?.username ?? '';

  const addPicked = useCallback(
    (result: Awaited<ReturnType<typeof picker.library>>) => {
      if (!result) return;
      if (!result.ok) {
        setProblem(result.message);
        return;
      }
      setFiles((current) => {
        const next = acceptPicked(current, result.files);
        const video = result.files.some((f) => mediaKind(f.mime) === 'video');
        setProblem(next.problem ? t(`posts.compose.${next.problem === 'file_too_large' && video ? 'videoTooLarge' : PROBLEM_KEY[next.problem]}`) : null);
        return next.files;
      });
    },
    // `t` and `picker` are stable enough here: a language change only re-words a message that is already shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const pickPhoto = () => void picker.library('photo', 4 - files.length).then(addPicked);
  const pickVideo = () => void picker.library('video', 1).then(addPicked);
  const takePhoto = () => void picker.camera('photo').then(addPicked);
  const recordVideo = () => void picker.camera('video').then(addPicked);
  const [cameraMenu, setCameraMenu] = useState(false);

  // Opened from the Create page with "Photo" or "Video": the picker opens at once.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !live) return;
    opened.current = true;
    if (params.pick === 'photo') void picker.library('photo', 4).then(addPicked);
    else if (params.pick === 'video') void picker.library('video', 1).then(addPicked);
    // Runs once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);

  // The only community pre-chosen is one I can post to.
  useEffect(() => {
    if (visibility === 'community' && communityId === null && communities.data?.length === 1) setCommunityId(communities.data[0]?.id ?? null);
  }, [visibility, communityId, communities.data]);

  // Leaving with unsaved work asks first. "Discard" lets the blocked navigation run again once the block is off.
  const [discard, setDiscard] = useState(false);
  const blocked = useRef<(() => void) | null>(null);
  const disablePrevention = usePreventRemove(dirty && !discard && !publish.isPending, ({ repeat }) => {
    blocked.current = repeat;
    confirmAction({
      title: t('posts.compose.discardTitle'),
      message: t('posts.compose.discardText'),
      confirmLabel: t('posts.compose.discardConfirm'),
      cancelLabel: t('posts.compose.keepEditing'),
      destructive: true,
      onConfirm: () => setDiscard(true),
    });
  });
  useEffect(() => {
    if (discard) blocked.current?.();
  }, [discard]);

  const draftProblem = validateDraft({ body, visibility, communityId, media: files });
  const send = () => {
    setProblem(null);
    setProgress(0);
    publish.mutate(
      { body, visibility, communityId: visibility === 'community' ? communityId : null, files, onProgress: setProgress },
      {
        onSuccess: (post) => {
          disablePrevention();
          router.replace(ROUTES.post(post.id));
        },
        onError: (e) => setProblem(e instanceof Error ? e.message : t('messages.errors.unknown')),
      },
    );
  };

  if (postsService.source === 'unavailable' || !live) {
    return (
      <View style={[styles.root, { padding: 20 }]}>
        <Notice tone="info" title={t('posts.feed.unavailableTitle')} message={t('posts.feed.unavailableText')} />
      </View>
    );
  }

  const remaining = body.length;
  const visibilityOptions = [
    { value: 'public' as const, label: t('posts.compose.visibilityPublic') },
    { value: 'friends' as const, label: t('posts.compose.visibilityFriends') },
    { value: 'community' as const, label: t('posts.compose.visibilityCommunity') },
  ];
  const visibilityText = { public: 'visibilityPublicText', friends: 'visibilityFriendsText', community: 'visibilityCommunityText' } as const;
  const canPublish = draftProblem === null && !publish.isPending && (visibility !== 'community' || communityId !== null);

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + 44 : 0}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.author}>
          <Avatar name={name || '?'} size={44} uri={profile.data?.avatarUrl} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong" numberOfLines={1}>{name}</Text>
            {profile.data?.username ? <Text variant="caption" tone="secondary">@{profile.data.username}</Text> : null}
          </View>
        </View>

        <TextInput
          style={styles.input}
          value={body}
          onChangeText={setBody}
          multiline
          maxLength={MAX_POST_CHARS}
          autoFocus={params.pick === undefined}
          placeholder={t('posts.compose.bodyPlaceholder')}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={t('posts.compose.bodyLabel')}
          editable={!publish.isPending}
        />
        <View style={styles.bar}>
          <Text variant="caption" tone={remaining > MAX_POST_CHARS - 100 ? 'secondary' : 'muted'}>{remaining}/{MAX_POST_CHARS}</Text>
        </View>

        {files.length > 0 ? (
          <View style={styles.thumbs}>
            {files.map((f) => (
              <View key={f.uri} style={styles.thumb}>
                {mediaKind(f.mime) === 'image' ? (
                  <Image source={{ uri: f.uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" accessibilityIgnoresInvertColors />
                ) : (
                  <View style={{ alignItems: 'center', gap: 4 }}>
                    <Icon name="video" size={28} tone="secondary" />
                    <Text variant="caption" tone="secondary">{t('posts.compose.videoAttached')}</Text>
                  </View>
                )}
                <Pressable accessibilityRole="button" accessibilityLabel={t('posts.compose.removeFile')} onPress={() => setFiles((cur) => cur.filter((x) => x.uri !== f.uri))} style={styles.remove} hitSlop={8} disabled={publish.isPending}>
                  <Icon name="close" size={14} color={colors.onHud} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.tools}>
          <Chip label={t('posts.compose.addPhoto')} icon="image" onPress={publish.isPending ? undefined : pickPhoto} />
          <Chip label={t('posts.compose.addVideo')} icon="video" onPress={publish.isPending ? undefined : pickVideo} />
          <Chip label={t('posts.compose.camera')} icon="camera" onPress={publish.isPending ? undefined : () => setCameraMenu(true)} />
        </View>

        <View style={styles.section}>
          <Text variant="overline">{t('posts.compose.visibilityTitle')}</Text>
          <Segmented options={visibilityOptions} value={visibility} onChange={setVisibility} accessibilityLabel={t('posts.compose.visibilityTitle')} />
          <Text variant="caption" tone="secondary">{t(`posts.compose.${visibilityText[visibility]}`)}</Text>
        </View>

        {visibility === 'community' ? (
          <View style={styles.section}>
            <Text variant="overline">{t('posts.compose.chooseCommunity')}</Text>
            {communities.data && communities.data.length === 0 ? <Notice tone="warning" message={t('posts.compose.noCommunities')} /> : null}
            {communities.isError ? <Notice tone="error" message={communities.error.message} /> : null}
            <View accessibilityRole="radiogroup">
              {communities.data?.map((c) => (
                <Pressable key={c.id} accessibilityRole="radio" accessibilityState={{ checked: communityId === c.id }} onPress={() => setCommunityId(c.id)} style={styles.radio}>
                  <Check checked={communityId === c.id} kind="radio" />
                  <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>{c.name}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {problem ? <Notice tone="error" message={problem} /> : null}
        {draftProblem === 'too_long' ? <Notice tone="error" message={t('posts.compose.tooLong')} /> : null}
        {publish.isPending && files.length > 0 ? (
          <View style={{ gap: 6 }}>
            <Text variant="caption" tone="secondary">{progress < 1 ? t('posts.compose.uploading', { percent: Math.round(progress * 100) }) : t('posts.compose.publishing')}</Text>
            <ProgressBar value={progress} />
          </View>
        ) : null}

        <Button label={publish.isPending ? t('posts.compose.publishing') : t('posts.compose.publish')} icon="send" fullWidth loading={publish.isPending} disabled={!canPublish} onPress={send} />
      </ScrollView>
      <ActionMenu
        visible={cameraMenu}
        title={t('posts.compose.camera')}
        onClose={() => setCameraMenu(false)}
        actions={[
          { key: 'photo', label: t('posts.compose.takePhoto'), icon: 'camera', onPress: takePhoto },
          { key: 'video', label: t('posts.compose.recordVideo'), icon: 'video', onPress: recordVideo },
        ]}
      />
    </KeyboardAvoidingView>
  );
}
