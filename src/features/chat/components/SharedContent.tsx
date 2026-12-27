import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDate, formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Button, ErrorState, Icon, ListGroup, ListRow, LoadingState, Photo, Tabs, Text } from '@/shared/components';

import { clock, fileSize, isVoice } from '../domain/files';
import { linksOf } from '../domain/shared';
import { useShared } from '../hooks/chatQueries';
import { attachmentKey, useAttachmentUrls } from '../hooks/useAttachmentUrls';
import { keepMessage } from '../hooks/useChatMessage';
import type { Attachment, ChatMessage, SharedKind } from '../types';

const COLUMNS = 3;

/** What was shared in a chat, newest first: photos and videos, links, files and voice messages. A page at a time. */
export function SharedContent({ conversationId, closed = false, onLeave }: { conversationId: string; /** Nobody writes in this chat any more. */ closed?: boolean; /** Called before a file opens over the app (a sheet closes itself). */ onLeave?(): void }) {
  const t = useT();
  const [kind, setKind] = useState<SharedKind>('media');
  const shared = useShared(conversationId, kind);
  const messages = useMemo(() => shared.data?.pages.flat() ?? [], [shared.data]);
  const files = useMemo(() => (kind === 'links' ? [] : messages.flatMap((m) => m.attachments.map((a) => ({ file: a, message: m, at: m.createdAt, sender: m.sender?.displayName ?? m.sender?.username ?? null })))), [kind, messages]);
  const links = useMemo(() => (kind === 'links' ? linksOf(messages) : []), [kind, messages]);
  const client = useQueryClient();
  const open = (message: ChatMessage) => {
    if (message.seq === null) return;
    onLeave?.();
    keepMessage(client, message);
    router.push(ROUTES.chatFile(conversationId, message.seq, { shared: true, closed }));
  };
  const empty = { media: t('messages.shared.noMedia'), links: t('messages.shared.noLinks'), files: t('messages.shared.noFiles') }[kind];
  const line = (parts: Array<string | null>) => parts.filter(Boolean).join(' · ');

  return (
    <View style={{ gap: 12 }}>
      <Tabs
        value={kind}
        onChange={setKind}
        options={[
          { value: 'media', label: t('messages.shared.media') },
          { value: 'links', label: t('messages.shared.links') },
          { value: 'files', label: t('messages.shared.files') },
        ]}
      />
      {shared.isPending ? (
        <LoadingState layout="list" count={2} />
      ) : shared.isError ? (
        <ErrorState message={shared.error.message} onRetry={() => void shared.refetch()} />
      ) : (kind === 'links' ? links.length : files.length) === 0 && !shared.hasNextPage ? (
        <Text variant="caption" tone="secondary" style={{ textAlign: 'center', paddingVertical: 24 }}>{empty}</Text>
      ) : kind === 'media' ? (
        <MediaGrid files={files} onOpen={open} />
      ) : kind === 'links' ? (
        <ListGroup>
          {links.map((l) => (
            <ListRow key={l.key} icon="globe" title={l.host} subtitle={line([l.note ?? l.url, l.sender, formatDate(l.at, 'medium')])} accessibilityLabel={l.url} onPress={() => void Linking.openURL(l.url)} />
          ))}
        </ListGroup>
      ) : (
        <ListGroup>
          {files.map(({ file, message, at, sender }) => {
            const size = fileSize(file.size);
            const sound = file.mime.startsWith('audio/');
            return <ListRow key={file.id} icon={isVoice(file) ? 'mic' : sound ? 'headset' : 'document'} title={isVoice(file) ? t('messages.room.voiceMessage') : file.name} subtitle={line([sender, formatDate(at, 'medium'), isVoice(file) && file.durationMs ? clock(file.durationMs / 1000) : `${formatNumber(size.value)} ${size.unit}`])} onPress={() => open(message)} />;
          })}
        </ListGroup>
      )}
      {shared.hasNextPage ? <Button label={t('messages.shared.more')} variant="secondary" compact loading={shared.isFetchingNextPage} onPress={() => void shared.fetchNextPage()} /> : null}
    </View>
  );
}

function MediaGrid({ files, onOpen }: { files: ReadonlyArray<{ file: Attachment; message: ChatMessage }>; onOpen(message: ChatMessage): void }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const pictures = useMemo(() => files.flatMap(({ file }) => (file.mime.startsWith('image/') ? [file] : [])), [files]);
  const urls = useAttachmentUrls(pictures, true);
  const rows = Array.from({ length: Math.ceil(files.length / COLUMNS) }, (_, i) => files.slice(i * COLUMNS, (i + 1) * COLUMNS));
  return (
    <View style={{ gap: 3, borderRadius: radius.lg, overflow: 'hidden' }}>
      {rows.map((row) => (
        <View key={row[0]!.file.id} style={{ flexDirection: 'row', gap: 3 }}>
          {row.map(({ file, message }) => {
            const url = urls[attachmentKey(file)];
            const video = file.mime.startsWith('video/');
            return (
              <Pressable
                key={file.id}
                accessibilityRole="imagebutton"
                accessibilityLabel={video ? t('messages.shared.openVideo') : t('messages.room.openPhoto')}
                onPress={() => onOpen(message)}
                style={{ flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceSecondary }}
              >
                {video ? <Icon name="play" size={26} color={colors.text} /> : url ? <Photo source={{ uri: url }} style={{ width: '100%', height: '100%' }} /> : null}
              </Pressable>
            );
          })}
          {Array.from({ length: COLUMNS - row.length }, (_, i) => <View key={i} style={{ flex: 1 }} />)}
        </View>
      ))}
    </View>
  );
}
