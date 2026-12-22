import { router, Stack, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useMyProfile } from '@/features/account/public';
import { useVenueTypes } from '@/features/venues';
import { ActionMenu, Avatar, Button, Icon, GlassBackdrop, ListGroup, ListRow, Notice, ProgressBar, Text, TextField } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { MAX_POST_CHARS, acceptPicked, mediaKind, validateDraft, type PickProblem } from '../domain/validation';
import { useMyPostCommunities, usePostsUser, usePublishPost } from '../hooks/postQueries';
import { usePostMediaPicker } from '../hooks/usePostMediaPicker';
import { postsService } from '../services';
import type { PickedMedia, PostVisibility } from '../types';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  content: { paddingHorizontal: t.layout.screenPadding, gap: 12, paddingBottom: t.spacing.xxxl },
  author: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, minHeight: 72, paddingVertical: 8 },
  strip: { flexDirection: 'row' as const, gap: 10 },
  thumb: { width: 110, height: 110, borderRadius: 18, overflow: 'hidden' as const, backgroundColor: t.colors.surface, alignItems: 'center' as const, justifyContent: 'center' as const },
  add: { width: 110, height: 110, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed' as const, borderColor: t.colors.border, alignItems: 'center' as const, justifyContent: 'center' as const },
  remove: { position: 'absolute' as const, top: 6, right: 6, width: 28, height: 28, borderRadius: 14, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.hud },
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
  const venueTypes = useVenueTypes();

  const [body, setBody] = useState('');
  const [files, setFiles] = useState<PickedMedia[]>([]);
  const [visibility, setVisibility] = useState<PostVisibility>(params.community ? 'community' : 'friends');
  const [communityId, setCommunityId] = useState<string | null>(params.community ?? null);
  const [problem, setProblem] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [venueId, setVenueId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'visibility' | 'community' | 'venue' | 'media' | null>(null);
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
      { body, visibility, communityId: visibility === 'community' ? communityId : null, files, venueId, onProgress: setProgress },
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

  const visibilityLabel = { public: t('posts.compose.visibilityPublic'), friends: t('posts.compose.visibilityFriends'), community: t('posts.compose.visibilityCommunity') }[visibility];
  const canPublish = draftProblem === null && !publish.isPending && (visibility !== 'community' || communityId !== null);
  const community = communities.data?.find((c) => c.id === communityId);
  const venue = venueTypes.find((v) => v.definition.id === venueId);
  const hasVideo = files.some((f) => mediaKind(f.mime) === 'video');
  const header = () => <Button compact label={t('posts.compose.publish')} loading={publish.isPending} disabled={!canPublish} onPress={send} />;

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + 60 : 0}>
      <GlassBackdrop />
      <Stack.Screen options={{ title: t('posts.compose.title'), headerRight: header }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable accessibilityRole="button" accessibilityLabel={t('posts.compose.visibilityTitle')} onPress={() => setSheet('visibility')} style={styles.author}>
          <Avatar name={name || '?'} userId={profile.data?.id} size={44} uri={profile.data?.avatarUrl} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="bodyStrong" numberOfLines={1}>{name}</Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>{visibilityLabel}</Text>
          </View>
          <Icon name="chevron-right" size={18} tone="secondary" />
        </Pressable>

        <TextField
          label={t('posts.compose.bodyTitle')}
          value={body}
          onChangeText={setBody}
          multiline
          boxHeight={150}
          maxLength={MAX_POST_CHARS}
          placeholder={t('posts.compose.bodyPlaceholder')}
          editable={!publish.isPending}
          helper={body.length > MAX_POST_CHARS - 100 ? `${body.length}/${MAX_POST_CHARS}` : undefined}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} keyboardShouldPersistTaps="handled">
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
          {!hasVideo && files.length < 4 ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('posts.compose.addPhoto')} onPress={() => setSheet('media')} disabled={publish.isPending} style={styles.add}>
              <Icon name="plus" size={26} tone="secondary" />
            </Pressable>
          ) : null}
        </ScrollView>

        <ListGroup>
          <ListRow icon="globe" title={t('posts.compose.visibilityRow')} subtitle={visibilityLabel} onPress={() => setSheet('visibility')} />
          <ListRow icon="people" title={t('posts.compose.communityRow')} subtitle={visibility === 'community' && community ? community.name : t('posts.compose.notChosen')} onPress={() => setSheet('community')} />
          <ListRow icon="pin" title={t('posts.compose.venueRow')} subtitle={venue?.definition.name ?? t('posts.compose.notChosen')} onPress={() => setSheet('venue')} />
        </ListGroup>

        {visibility === 'community' && communities.data && communities.data.length === 0 ? <Notice tone="warning" message={t('posts.compose.noCommunities')} /> : null}
        {communities.isError ? <Notice tone="error" message={communities.error.message} /> : null}
        {problem ? <Notice tone="error" message={problem} /> : null}
        {draftProblem === 'too_long' ? <Notice tone="error" message={t('posts.compose.tooLong')} /> : null}
        {publish.isPending && files.length > 0 ? (
          <View style={{ gap: 6 }}>
            <Text variant="caption" tone="secondary">{progress < 1 ? t('posts.compose.uploading', { percent: Math.round(progress * 100) }) : t('posts.compose.publishing')}</Text>
            <ProgressBar value={progress} />
          </View>
        ) : null}
      </ScrollView>

      <ActionMenu
        visible={sheet === 'visibility'}
        title={t('posts.compose.visibilityTitle')}
        onClose={() => setSheet(null)}
        actions={(['public', 'friends', 'community'] as const).map((value) => ({
          key: value,
          label: { public: t('posts.compose.visibilityPublic'), friends: t('posts.compose.visibilityFriends'), community: t('posts.compose.visibilityCommunity') }[value],
          selected: visibility === value,
          onPress: () => {
            setVisibility(value);
            // iOS cannot open a second sheet while the first is still closing.
            if (value === 'community' && communityId === null) setTimeout(() => setSheet('community'), 400);
          },
        }))}
      />
      <ActionMenu
        visible={sheet === 'community'}
        title={communities.data?.length === 0 ? t('posts.compose.noCommunities') : t('posts.compose.chooseCommunity')}
        onClose={() => setSheet(null)}
        actions={[
          { key: 'none', label: t('posts.compose.notChosen'), selected: visibility !== 'community', onPress: () => { setCommunityId(null); setVisibility((v) => (v === 'community' ? 'friends' : v)); } },
          ...(communities.data ?? []).map((c) => ({ key: c.id, label: c.name, selected: visibility === 'community' && communityId === c.id, onPress: () => { setCommunityId(c.id); setVisibility('community'); } })),
        ]}
      />
      <ActionMenu
        visible={sheet === 'venue'}
        title={t('posts.compose.venueRow')}
        onClose={() => setSheet(null)}
        actions={[
          { key: 'none', label: t('posts.compose.notChosen'), selected: venueId === null, onPress: () => setVenueId(null) },
          ...venueTypes.map((v) => ({ key: v.definition.id, label: v.definition.name, selected: venueId === v.definition.id, onPress: () => setVenueId(v.definition.id) })),
        ]}
      />
      <ActionMenu
        visible={sheet === 'media'}
        title={t('posts.compose.addPhoto')}
        onClose={() => setSheet(null)}
        actions={[
          { key: 'photo', label: t('posts.compose.addPhoto'), icon: 'image', onPress: pickPhoto },
          ...(files.length === 0 ? [{ key: 'video', label: t('posts.compose.addVideo'), icon: 'video' as const, onPress: pickVideo }] : []),
          { key: 'takePhoto', label: t('posts.compose.takePhoto'), icon: 'camera' as const, onPress: takePhoto },
          ...(files.length === 0 ? [{ key: 'record', label: t('posts.compose.recordVideo'), icon: 'video' as const, onPress: recordVideo }] : []),
        ]}
      />
    </KeyboardAvoidingView>
  );
}
