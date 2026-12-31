import { useCallback, useEffect, useRef, useState, type ComponentProps, type ComponentRef } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatNumber, useT } from '@/core/i18n';
import { useIsModuleAvailable } from '@/core/modules';
import { Avatar, IconButton, Icon, Text, useKeyboardOpen, withFont } from '@/shared/components';
import { useStyles, useInputSide, useTheme, type Theme } from '@/core/theme';

import type { AttachedMessage } from '../domain/attached';
import { completeMention, suggestMentions } from '../domain/mentions';
import { useMediaPicker } from '../hooks/useMediaPicker';
import { usePhotoLibrary } from '../hooks/usePhotoLibrary';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import type { PickedMedia, PickResult } from '../services/pickedFiles';
import { openPhoto, type LibraryPhoto } from '../services/photoLibrary';
import { useChatPanels, type ChatPanel } from '../messageCards';
import type { ChatMessage, ConversationMember } from '../types';
import type { StickerId } from '../domain/stickers';
import { AttachSheets, type AttachSheet } from './AttachSheets';
import { AttachPanel, type AttachKind } from './AttachPanel';
import { useMessageKind, useMessageWords } from './ConversationRow';
import { PanelHost } from './PanelHost';
import { StickerPanel } from './StickerPanel';

export const STICKERS = 'stickers';
const NO_PANELS: readonly ChatPanel[] = [];

/** What was typed but not sent, per conversation, for as long as the app runs. */
const drafts = new Map<string, string>();

const createStyles = (t: Theme) => ({
  wrap: { paddingHorizontal: 10, paddingTop: 8, gap: t.spacing.xs },
  context: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, paddingHorizontal: t.spacing.sm, paddingVertical: t.spacing.xs, borderStartWidth: 3, borderStartColor: t.colors.primary, backgroundColor: t.colors.surfaceSecondary, borderRadius: t.radius.sm },
  /** The buttons stay at the last line while the text grows. */
  row: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 6 },
  people: { gap: 8, paddingHorizontal: 10, paddingBottom: 4 },
  person: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, height: 44, paddingStart: 6, paddingEnd: 14, borderRadius: t.radius.pill, backgroundColor: t.colors.surfaceSecondary },
  /** The pictures of the games and the gifts: a lit ground with a ring while their panel is open. */
  pick: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 2 },
  inside: { flexDirection: 'row' as const, alignItems: 'center' as const, height: 42, paddingEnd: 2 },
  field: { flex: 1, minWidth: 0, flexDirection: 'row' as const, alignItems: 'flex-end' as const, borderRadius: 22, borderWidth: 1, borderColor: t.colors.border, backgroundColor: t.colors.surface },
  input: withFont({ flex: 1, minWidth: 0, minHeight: 42, maxHeight: 126, paddingStart: 16, paddingEnd: 2, paddingTop: 11, paddingBottom: 11, color: t.colors.text, fontSize: 15, lineHeight: 20, outlineWidth: 0, outlineStyle: 'solid' as const }),
});

interface Props {
  /** Keeps what was typed when the person leaves and comes back. */
  conversationId: string;
  /** Who can be named with @ (a group or a channel; nobody in a direct chat). */
  people?: readonly ConversationMember[];
  disabled?: boolean;
  disabledReason?: string;
  replyTo: ChatMessage | null;
  editing: ChatMessage | null;
  onCancelContext(): void;
  onSendText(text: string): void;
  onSendSticker(sticker: StickerId): void;
  onSendAttached(message: AttachedMessage): void;
  onSendPoll: ComponentProps<typeof AttachSheets>['onPoll'];
  /** In the order they were chosen; each becomes its own message. */
  onSendFiles(files: readonly PickedMedia[]): void;
  onSubmitEdit(text: string): void;
  onTyping(hasText: boolean): void;
  onProblem(message: string): void;
  /** Which kinds of attachment this build can really send. Demo mode sends text only. */
  attachmentsEnabled: boolean;
  /** What stands in the place of the keyboard: `STICKERS`, or the id of a panel of another module; the room puts it away too. */
  dock: string | null;
  onDock(open: string | null): void;
  /** Everybody else, for the panels of the games and the gifts; without it (a community channel) there are none. */
  panelsFor?: { group: boolean; people: readonly ConversationMember[] };
  /** A panel has sent something: it is on the server already. */
  onSent(): void;
  /** What a screen reader calls the box; the visible hint stays short. */
  placeholder?: string;
}

/**
 * Text input with reply/edit context, Catpa's stickers, the attachment panel (`AttachPanel`), voice recording and, while nothing is typed, the buttons of the
 * games and the gifts (`CHAT_PANEL_EXTENSION`); without those the camera stands there.
 */
export function Composer({ conversationId, people = [], disabled, disabledReason, replyTo, editing, onCancelContext, onSendText, onSendSticker, onSendAttached, onSendPoll, onSendFiles, onSubmitEdit, onTyping, onProblem, attachmentsEnabled, dock, onDock, panelsFor, onSent, placeholder }: Props) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const inputSide = useInputSide();
  const t = useT();
  const picker = useMediaPicker();
  const voice = useVoiceRecorder();
  const [text, setText] = useState(() => drafts.get(conversationId) ?? '');
  /** `closing`: it is still going down. `instant`: it took the keyboard's place. */
  const [panel, setPanel] = useState<{ closing: boolean; instant: boolean } | null>(null);
  const [sheet, setSheet] = useState<AttachSheet | null>(null);
  const [busy, setBusy] = useState(false);
  const closed = useCallback(() => setPanel(null), []);
  const stickers = dock === STICKERS;
  const offered = useChatPanels();
  const panels = attachmentsEnabled && panelsFor && !editing ? offered : NO_PANELS;
  const open = panels.find((p) => p.id === dock);
  /** The keyboard (or something else) stood where the panel opens: it takes the place at once. */
  const [instant, setInstant] = useState(false);
  const undock = useCallback(() => onDock(null), [onDock]);
  const narrow = useWindowDimensions().width < 350;
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const friendsOn = useIsModuleAvailable('friends');
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardOpen();
  // Over the keyboard the box needs only a little air; without it, the home bar's room.
  // The attachment panel reaches the edge of the screen and keeps that room itself.
  const wrap = [styles.wrap, { paddingBottom: panel || open ? 0 : keyboard ? 8 : Math.max(insets.bottom, 12) }];

  // Editing fills the box with the old text once; afterwards the unsent text is back.
  const [editingId, setEditingId] = useState<string | null>(null);
  if ((editing?.id ?? null) !== editingId) {
    setEditingId(editing?.id ?? null);
    setText(editing ? (editing.content ?? '') : (drafts.get(conversationId) ?? ''));
  }

  // Answering or editing starts writing at once.
  const kindOf = useMessageKind();
  const words = useMessageWords();
  const contextId = editing?.id ?? replyTo?.id ?? null;
  useEffect(() => {
    if (contextId) input.current?.focus();
  }, [contextId]);

  if (disabled) {
    return (
      <View style={wrap}>
        <Text variant="caption" tone="muted" style={{ textAlign: 'center', paddingVertical: 12 }}>{disabledReason ?? t('messages.room.cannotPost')}</Text>
      </View>
    );
  }

  const change = (value: string) => {
    setText(value);
    if (!editing) drafts.set(conversationId, value);
    onTyping(value.trim().length > 0);
  };
  const submit = () => {
    const value = text.trim();
    if (!value) return;
    if (editing) onSubmitEdit(value);
    else {
      onSendText(value);
      drafts.delete(conversationId);
    }
    setText('');
    onTyping(false);
  };
  const closePanel = () => setPanel((p) => (p ? { ...p, closing: true } : null));
  /** Sends what can be sent and says what could not. The panel stays when the picker was cancelled. */
  const handle = async (pick: () => Promise<readonly PickResult[]>) => {
    setBusy(true);
    const results = await pick();
    setBusy(false);
    if (results.length === 0) return;
    closePanel();
    const files = results.filter((r) => r.ok);
    if (files.length > 0) onSendFiles(files);
    const problem = results.find((r) => !r.ok);
    if (problem) onProblem(problem.message);
  };
  const sendPhotos = (photos: readonly LibraryPhoto[]) => {
    closePanel();
    void handle(async () => {
      const results: PickResult[] = [];
      for (const photo of photos) results.push(await openPhoto(photo));
      return results;
    });
  };
  const stopAndSend = async (keep: boolean) => {
    setBusy(true);
    const { file, message } = await voice.finish(keep);
    setBusy(false);
    if (file) onSendFiles([{ file, type: 'audio' }]);
    else if (message) onProblem(message);
  };

  if (voice.recording) {
    const seconds = Math.floor(voice.durationMs / 1000);
    const clock = `${formatNumber(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
    return (
      <View style={[...wrap, styles.row, { alignItems: 'center' }]}>
        <IconButton shape="round" icon="trash-outline" color={colors.danger} label={t('messages.attach.cancelRecording')} onPress={() => void stopAndSend(false)} />
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="radio-button-on" size={14} tone="danger" />
          <Text variant="bodyStrong">{t('messages.attach.recording', { time: clock })}</Text>
        </View>
        <IconButton variant="solid" shape="round" icon="send" label={t('messages.attach.stopRecording')} onPress={() => void stopAndSend(true)} />
      </View>
    );
  }

  const hasText = text.trim().length > 0;
  const suggested = people.length > 0 ? suggestMentions(text, people) : [];
  const record = () => {
    setPanel(null);
    onDock(null);
    void voice.start().then((problem) => {
      if (problem) onProblem(problem);
    });
  };
  const togglePanel = () => {
    if (panel && !panel.closing) return closePanel();
    onDock(null);
    setPanel({ closing: false, instant: keyboard || dock !== null });
    return Keyboard.dismiss();
  };
  const openSheet = (which: AttachSheet) => {
    closePanel();
    setSheet(which);
  };
  const kinds: AttachKind[] = [
    { key: 'photo', icon: 'images', label: t('messages.attach.photo'), color: colors.accents[1], onPress: () => void handle(picker.library) },
    { key: 'camera', icon: 'camera', label: t('messages.attach.camera'), color: colors.accents[2], onPress: () => void handle(picker.camera) },
    { key: 'file', icon: 'document', label: t('messages.attach.file'), color: colors.accents[3], onPress: () => void handle(picker.file) },
    { key: 'voice', icon: 'mic', label: t('messages.attach.voice'), color: colors.accents[4], onPress: record },
    { key: 'place', icon: 'pin', label: t('messages.attach.place'), color: colors.accents[0], onPress: () => openSheet('place') },
    ...(friendsOn ? [{ key: 'contact', icon: 'person' as const, label: t('messages.attach.contact'), color: colors.accents[2], onPress: () => openSheet('contact') }] : []),
    { key: 'poll', icon: 'chart', label: t('messages.attach.poll'), color: colors.accents[1], onPress: () => openSheet('poll') },
  ];
  const toggleStickers = () => {
    setPanel(null);
    if (stickers) {
      onDock(null);
      input.current?.focus();
    } else {
      Keyboard.dismiss();
      onDock(STICKERS);
    }
  };
  const toggleDock = (id: string) => {
    setInstant(keyboard || panel !== null || dock !== null);
    setPanel(null);
    Keyboard.dismiss();
    onDock(dock === id ? null : id);
  };
  return (
    <View style={wrap}>
      {suggested.length > 0 ? (
        <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -10, flexGrow: 0 }} contentContainerStyle={styles.people}>
          {suggested.map((p) => (
            <Pressable key={p.userId} accessibilityRole="button" accessibilityLabel={t('messages.room.mention', { name: p.displayName ?? p.username })} onPress={() => change(completeMention(text, p.username))} style={styles.person}>
              <Avatar name={p.displayName ?? p.username} userId={p.userId} uri={p.avatarUrl} size={32} />
              <Text variant="captionStrong" numberOfLines={1} style={{ maxWidth: 160 }}>{p.displayName ?? p.username}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {replyTo || editing ? (
        <View style={styles.context}>
          <View style={{ flex: 1 }}>
            <Text variant="captionStrong" tone="accent" numberOfLines={1}>
              {editing ? t('messages.room.editing') : t('messages.room.replyingTo', { name: replyTo?.sender?.displayName ?? replyTo?.sender?.username ?? t('messages.room.senderUnknown') })}
            </Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>{words((editing ?? replyTo)?.content) || (replyTo ? kindOf(replyTo) : '')}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.shared.cancel')} onPress={onCancelContext} hitSlop={10}>
            <Icon name="close" size={18} tone="secondary" />
          </Pressable>
        </View>
      ) : null}
      <View style={styles.row}>
        {attachmentsEnabled && !editing ? (
          <IconButton icon={panel && !panel.closing ? 'close' : 'plus'} busy={busy} label={panel && !panel.closing ? t('common.shared.close') : t('messages.room.attach')} onPress={togglePanel} />
        ) : null}
        <View style={styles.field}>
          <TextInput
            ref={input}
            value={text}
            onChangeText={change}
            onFocus={() => { onDock(null); setPanel(null); }}
            placeholder={t('messages.room.placeholder')}
            placeholderTextColor={colors.textSecondary}
            multiline
            {...(Platform.OS === 'web' ? { rows: 1 } : null)}
            maxLength={4000}
            style={[styles.input, inputSide]}
            accessibilityLabel={placeholder ?? t('messages.room.placeholder')}
          />
          <View style={styles.inside}>
          {editing ? null : <IconButton size={38} variant="ghost" icon={stickers ? 'keyboard' : 'sticker'} color={colors.textSecondary} label={stickers ? t('messages.stickers.keyboard') : t('messages.stickers.title')} onPress={toggleStickers} />}
          {attachmentsEnabled && !editing && !hasText && !narrow ? <IconButton size={38} variant="ghost" icon="mic" color={colors.textSecondary} disabled={busy} label={t('messages.attach.voice')} onPress={record} /> : null}
          </View>
        </View>
        {panels.length > 0 && !hasText ? (
          panels.map((p) => {
            const on = p.id === dock;
            const look = p.open(colors);
            return (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                accessibilityLabel={p.label()}
                accessibilityState={{ expanded: on }}
                onPress={() => toggleDock(p.id)}
                style={({ pressed }) => [styles.pick, { backgroundColor: on ? look.ground : colors.surfaceSecondary, borderColor: on ? look.ring : 'transparent', transform: [{ scale: pressed ? 0.92 : 1 }] }]}
              >
                <p.Icon conversationId={conversationId} size={29} />
              </Pressable>
            );
          })
        ) : attachmentsEnabled && !editing && !hasText ? (
          <IconButton icon="camera" disabled={busy} label={t('messages.attach.camera')} onPress={() => void handle(picker.camera)} />
        ) : (
          <IconButton variant="solid" icon={editing ? 'check' : 'send'} disabled={!hasText} label={t('messages.room.send')} onPress={submit} />
        )}
      </View>
      <AttachSheets open={sheet} onClose={() => setSheet(null)} onSend={onSendAttached} onPoll={onSendPoll} />
      {stickers && !editing ? <StickerPanel onPick={onSendSticker} /> : null}
      {open && panelsFor ? (
        <PanelHost key={open.id} label={open.label()} instant={instant} onClose={undock}>
          <open.Panel conversationId={conversationId} group={panelsFor.group} people={panelsFor.people} onSent={onSent} onClose={undock} />
        </PanelHost>
      ) : null}
      {panel && attachmentsEnabled && !editing ? <PhonePanel kinds={kinds} instant={panel.instant} closing={panel.closing} onClosed={closed} onSend={sendPhotos} onLimit={onProblem} /> : null}
    </View>
  );
}

/** Reads the phone's library only while the panel is open. */
function PhonePanel(props: Omit<ComponentProps<typeof AttachPanel>, 'library'>) {
  return <AttachPanel {...props} library={usePhotoLibrary()} />;
}
