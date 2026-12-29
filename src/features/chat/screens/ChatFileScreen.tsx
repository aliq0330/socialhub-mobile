import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { formatDateTime, useT } from '@/core/i18n';
import { useTheme, withAlpha } from '@/core/theme';
import { useCurrentUserId } from '@/features/account/public';
import { Button, Icon, IconButton, Text, ZoomablePhoto, type IconName } from '@/shared/components';
import { tapFeedback } from '@/shared/utils/haptics';

import { useMessageWords } from '../components/ConversationRow';
import { FileFace } from '../components/files/FileFace';
import { FilePage } from '../components/files/FilePage';
import { FileText } from '../components/files/FileText';
import { SoundStage } from '../components/files/SoundStage';
import { ReactionBar } from '../components/ReactionBar';
import { ReactionPicture } from '../components/ReactionPicture';
import { ReportModal } from '../components/ReportModal';
import { fileView } from '../domain/files';
import { LIKE_EMOJI } from '../domain/reactions';
import { roomLink } from '../domain/roomLink';
import { attachmentKey, attachmentUrl } from '../hooks/useAttachmentUrls';
import { useChatMessage } from '../hooks/useChatMessage';
import { chatServices } from '../services';
import { canCopy, copyMessage, shareFile } from '../services/fileActions';
import type { Attachment } from '../types';

function FullVideo({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => p.play());
  return <VideoView player={player} nativeControls contentFit="contain" style={{ flex: 1 }} />;
}

function Stage({ file, url, width, height, onShare }: { file: Attachment; url: string; width: number; height: number; onShare(): void }) {
  const t = useT();
  const view = fileView(file.mime);
  if (view === 'photo') return <ZoomablePhoto url={url} label={t('messages.list.previewPhoto')} width={width} height={height} />;
  if (view === 'video') return <FullVideo url={url} />;
  if (view === 'audio') return <SoundStage url={url} file={file} />;
  if (view === 'text') return <FileText url={url} file={file} onShare={onShare} />;
  if (view === 'page') return <FilePage url={url} file={file} onShare={onShare} />;
  return <FileFace file={file} onShare={onShare} />;
}

/** One of the actions under the file: a round button with its name. */
function Action({ icon, label, danger, onPress }: { icon: IconName; label: string; danger?: boolean; onPress(): void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ flex: 1, minWidth: 0, maxWidth: 84, alignItems: 'center', gap: 4, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(colors.onPhoto, 0.14) }}>
        <Icon name={icon} size={20} color={danger ? colors.badge : colors.onPhoto} />
      </View>
      <Text variant="caption" numberOfLines={1} style={{ color: colors.onPhoto, fontSize: 11, lineHeight: 15 }}>{label}</Text>
    </Pressable>
  );
}

const TOP = 60;

interface Props {
  conversationId: string;
  /** The message's place in the chat; its file is what is shown. */
  seq: number;
  /** Opened from "what was shared", not from the chat itself. */
  fromShared?: boolean;
  /** Nobody can write or react here any more. */
  closed?: boolean;
}

/**
 * A photo, video, voice message or document of a chat over the whole screen, on black, with what a long press on the message offers:
 * reactions, answer, copy, report or delete. Only somebody who may read the chat gets the message and a working address for its file.
 */
export function ChatFileScreen({ conversationId, seq, fromShared = false, closed = false }: Props) {
  const words = useMessageWords();
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const me = useCurrentUserId();
  const { query, react, remove } = useChatMessage(conversationId, seq);
  const message = query.data;
  const file = message && !message.deletedAt ? message.attachments[0] : undefined;
  const address = useQuery({
    queryKey: ['chat', 'file-address', file ? attachmentKey(file) : ''],
    enabled: file !== undefined,
    // The store behind it knows how long an address works.
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async () => {
      const found = await attachmentUrl(file!);
      if (!found) throw new Error(t('messages.room.attachmentUnavailable'));
      return found;
    },
  });
  const url = file ? address.data : undefined;
  const [picking, setPicking] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [foot, setFoot] = useState(0);

  const close = () => (router.canGoBack() ? router.back() : router.replace(ROUTES.messages));
  const say = (text: string) => setNotice(text);
  const give = (emoji: string) => {
    if (!message) return;
    tapFeedback();
    setPicking(false);
    setNotice(null);
    react.mutate({ message, emoji }, { onError: (e) => say(e.message) });
  };
  const answer = () => {
    if (!message) return;
    roomLink.answer(message);
    if (fromShared) router.dismissTo(ROUTES.chat(conversationId));
    else close();
  };
  const copy = () => {
    if (!message) return;
    void copyMessage(message, attachmentUrl).then((ok) => say(ok ? t('messages.actions.copied') : t('messages.files.failed')), () => say(t('messages.files.failed')));
  };
  const share = () => {
    if (url && file) void shareFile(url, file).catch(() => say(t('messages.files.failed')));
  };
  const askRemove = () => {
    if (!message) return;
    Alert.alert(t('messages.actions.deleteTitle'), t('messages.actions.deleteText'), [
      { text: t('common.shared.cancel'), style: 'cancel' },
      { text: t('messages.actions.delete'), style: 'destructive', onPress: () => remove.mutate(message, { onSuccess: close, onError: (e) => say(e.message) }) },
    ]);
  };

  const mine = message?.sender?.id === me;
  const liked = message?.reactions.some((r) => r.emoji === LIKE_EMOJI && r.mine) ?? false;
  const photo = file ? fileView(file.mime) === 'photo' : false;
  const failed = query.isError || (message && !file) || address.isError;

  return (
    <View style={{ flex: 1, backgroundColor: colors.photoStage }}>
      {file && url ? (
        // A photo uses the whole screen, under the buttons; everything else stands between them.
        <View style={photo ? { flex: 1 } : { flex: 1, paddingTop: insets.top + TOP, paddingBottom: foot }}>
          <Stage file={file} url={url} width={width} height={height} onShare={share} />
        </View>
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14 }}>
          {failed ? (
            <>
              <Text variant="body" style={{ color: colors.onPhoto, textAlign: 'center' }}>{query.isError ? query.error.message : t('messages.room.attachmentUnavailable')}</Text>
              {query.isError ? <Button label={t('common.shared.retry')} variant="secondary" compact onPress={() => void query.refetch()} /> : null}
            </>
          ) : (
            <ActivityIndicator color={colors.onPhoto} />
          )}
        </View>
      )}

      <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: insets.top + 4, paddingBottom: 8, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: withAlpha(colors.photoStage, 0.45) }}>
        <IconButton icon="close" variant="onPhoto" label={t('common.shared.close')} onPress={close} />
        <View style={{ flex: 1, minWidth: 0 }}>
          {message ? (
            <>
              <Text variant="bodyStrong" numberOfLines={1} style={{ color: colors.onPhoto }}>{mine ? t('messages.files.you') : (message.sender?.displayName ?? message.sender?.username ?? t('messages.room.senderUnknown'))}</Text>
              <Text variant="caption" numberOfLines={1} style={{ color: withAlpha(colors.onPhoto, 0.72) }}>{formatDateTime(message.createdAt)}</Text>
            </>
          ) : null}
        </View>
        {url ? <IconButton icon="share" variant="onPhoto" label={t('messages.files.share')} onPress={share} /> : null}
      </View>

      {message && file ? (
        <View onLayout={(e) => setFoot(e.nativeEvent.layout.height)} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 10, paddingBottom: insets.bottom + 10, paddingHorizontal: 12, gap: 10, backgroundColor: withAlpha(colors.photoStage, 0.45) }}>
          {notice ? <Text variant="caption" accessibilityLiveRegion="polite" style={{ color: colors.onPhoto, textAlign: 'center' }}>{notice}</Text> : null}
          {picking ? <View style={{ alignItems: 'center' }}><ReactionBar reactions={message.reactions} onPick={give} /></View> : null}
          {message.content ? <Text variant="body" numberOfLines={4} style={{ color: colors.onPhoto, textAlign: 'center' }}>{words(message.content)}</Text> : null}
          {message.reactions.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: 6 }}>
              {message.reactions.map((r) => (
                <Pressable key={r.emoji} accessibilityRole="button" accessibilityState={{ selected: r.mine }} accessibilityLabel={t('messages.actions.react', { emoji: r.emoji })} disabled={closed} onPress={() => give(r.emoji)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 36, paddingHorizontal: 10, borderRadius: 18, borderWidth: 1.5, borderColor: r.mine ? colors.onPhotoAccent : 'transparent', backgroundColor: withAlpha(colors.onPhoto, 0.14) }}>
                  <ReactionPicture emoji={r.emoji} size={26} loops={2} run={r.count} />
                  <Text variant="captionStrong" style={{ color: colors.onPhoto }}>{r.count}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
            {closed ? null : (
              <View style={{ flexDirection: 'row', height: 44, borderRadius: 22, backgroundColor: withAlpha(colors.onPhoto, 0.14) }}>
                <Pressable accessibilityRole="button" accessibilityLabel={t('messages.actions.like')} accessibilityState={{ selected: liked }} onPress={() => give(LIKE_EMOJI)} style={({ pressed }) => ({ width: 52, height: 44, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.85 : 1 }] })}>
                  <Icon name="heart" size={22} color={liked ? colors.onPhotoAccent : colors.onPhoto} filled={liked} />
                </Pressable>
                <View style={{ width: 1, marginVertical: 11, backgroundColor: withAlpha(colors.onPhoto, 0.24) }} />
                <Pressable accessibilityRole="button" accessibilityLabel={t('messages.files.moreReactions')} accessibilityState={{ expanded: picking }} onPress={() => setPicking((v) => !v)} style={({ pressed }) => ({ width: 52, height: 44, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.85 : 1 }] })}>
                  <Icon name={picking ? 'close' : 'plus'} size={20} color={colors.onPhoto} />
                </Pressable>
              </View>
            )}
            <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'flex-end' }}>
              {closed ? null : <Action icon="reply" label={t('messages.actions.reply')} onPress={answer} />}
              {canCopy(message) ? <Action icon="copy" label={t('messages.actions.copy')} onPress={copy} /> : null}
              {mine ? <Action icon="trash" danger label={t('messages.actions.delete')} onPress={askRemove} /> : <Action icon="flag" label={t('messages.actions.report')} onPress={() => setReporting(true)} />}
            </View>
          </View>
        </View>
      ) : null}
      <ReportModal
        visible={reporting}
        onClose={() => setReporting(false)}
        onPick={(reason) => message && void chatServices.chat.report(message.id, reason).then((r) => say(r.ok ? t('messages.actions.reportDone') : r.error.message))}
      />
    </View>
  );
}
