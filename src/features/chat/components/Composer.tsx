import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Platform, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatNumber, useT } from '@/core/i18n';
import { Chip, IconButton, Icon, Text, useKeyboardOpen, withFont } from '@/shared/components';
import { useStyles, useTheme, type Theme } from '@/core/theme';

import { useMediaPicker, type PickResult } from '../hooks/useMediaPicker';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import type { ChatMessage, PickedFile } from '../types';
import type { StickerId } from '../domain/stickers';
import { StickerPanel } from './StickerPanel';

const createStyles = (t: Theme) => ({
  wrap: { paddingHorizontal: 10, paddingTop: 8, gap: t.spacing.xs },
  context: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, paddingHorizontal: t.spacing.sm, paddingVertical: t.spacing.xs, borderLeftWidth: 3, borderLeftColor: t.colors.primary, backgroundColor: t.colors.surfaceSecondary, borderRadius: t.radius.sm },
  /** The buttons stay at the last line while the text grows. */
  row: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 6 },
  field: { flex: 1, minWidth: 0, flexDirection: 'row' as const, alignItems: 'flex-end' as const, borderRadius: 22, borderWidth: 1, borderColor: t.colors.border, backgroundColor: t.colors.surface },
  input: withFont({ flex: 1, minWidth: 0, minHeight: 42, maxHeight: 126, paddingLeft: 16, paddingRight: 2, paddingTop: 11, paddingBottom: 11, color: t.colors.text, fontSize: 15, lineHeight: 20, outlineWidth: 0, outlineStyle: 'solid' as const }),
  menu: { flexDirection: 'row' as const, gap: t.spacing.sm, paddingBottom: t.spacing.xs },
});

interface Props {
  disabled?: boolean;
  disabledReason?: string;
  replyTo: ChatMessage | null;
  editing: ChatMessage | null;
  onCancelContext(): void;
  onSendText(text: string): void;
  onSendSticker(sticker: StickerId): void;
  onSendFile(file: PickedFile, type: 'image' | 'video' | 'audio' | 'file'): void;
  onSubmitEdit(text: string): void;
  onTyping(hasText: boolean): void;
  onProblem(message: string): void;
  /** Which kinds of attachment this build can really send. Demo mode sends text only. */
  attachmentsEnabled: boolean;
  placeholder?: string;
}

/** Text input with reply/edit context, Limo's stickers, attachment menu (library, camera, file), the camera and voice recording. */
export function Composer({ disabled, disabledReason, replyTo, editing, onCancelContext, onSendText, onSendSticker, onSendFile, onSubmitEdit, onTyping, onProblem, attachmentsEnabled, placeholder }: Props) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const t = useT();
  const picker = useMediaPicker();
  const voice = useVoiceRecorder();
  const [text, setText] = useState('');
  const [menu, setMenu] = useState(false);
  const [stickers, setStickers] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardOpen();
  // Over the keyboard the box needs only a little air; without it, the home bar's room.
  const wrap = [styles.wrap, { paddingBottom: keyboard ? 8 : Math.max(insets.bottom, 12) }];

  // Editing fills the box with the old text once.
  const [editingId, setEditingId] = useState<string | null>(null);
  if ((editing?.id ?? null) !== editingId) {
    setEditingId(editing?.id ?? null);
    setText(editing?.content ?? '');
  }

  // Answering or editing starts writing at once.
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
    onTyping(value.trim().length > 0);
  };
  const submit = () => {
    const value = text.trim();
    if (!value) return;
    if (editing) onSubmitEdit(value);
    else onSendText(value);
    setText('');
    onTyping(false);
  };
  const handle = async (pick: () => Promise<PickResult>) => {
    setMenu(false);
    setBusy(true);
    const result = await pick();
    setBusy(false);
    if (!result) return;
    if (!result.ok) return onProblem(result.message);
    onSendFile(result.file, result.type);
  };
  const stopAndSend = async (keep: boolean) => {
    setBusy(true);
    const { file, message } = await voice.finish(keep);
    setBusy(false);
    if (file) onSendFile(file, 'audio');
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
  const record = () => {
    setMenu(false);
    setStickers(false);
    void voice.start().then((problem) => {
      if (problem) onProblem(problem);
    });
  };
  const toggleStickers = () => {
    setMenu(false);
    if (stickers) {
      setStickers(false);
      input.current?.focus();
    } else {
      Keyboard.dismiss();
      setStickers(true);
    }
  };
  return (
    <View style={wrap}>
      {replyTo || editing ? (
        <View style={styles.context}>
          <View style={{ flex: 1 }}>
            <Text variant="captionStrong" tone="accent" numberOfLines={1}>
              {editing ? t('messages.room.editing') : t('messages.room.replyingTo', { name: replyTo?.sender?.displayName ?? replyTo?.sender?.username ?? t('messages.room.senderUnknown') })}
            </Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>{(editing ?? replyTo)?.content ?? ''}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.shared.cancel')} onPress={() => { onCancelContext(); if (editing) setText(''); }} hitSlop={10}>
            <Icon name="close" size={18} tone="secondary" />
          </Pressable>
        </View>
      ) : null}
      {menu && attachmentsEnabled ? (
        <View style={styles.menu}>
          <Chip icon="images-outline" label={t('messages.attach.photo')} onPress={() => void handle(picker.library)} />
          <Chip icon="camera-outline" label={t('messages.attach.camera')} onPress={() => void handle(picker.camera)} />
          <Chip icon="document-outline" label={t('messages.attach.file')} onPress={() => void handle(picker.file)} />
          <Chip icon="mic" label={t('messages.attach.voice')} onPress={record} />
        </View>
      ) : null}
      <View style={styles.row}>
        {attachmentsEnabled && !editing ? (
          <IconButton icon={menu ? 'close' : 'plus'} busy={busy} label={t('messages.room.attach')} onPress={() => setMenu((v) => !v)} />
        ) : null}
        <View style={styles.field}>
          <TextInput
            ref={input}
            value={text}
            onChangeText={change}
            onFocus={() => setStickers(false)}
            placeholder={placeholder ?? t('messages.room.placeholder')}
            placeholderTextColor={colors.textSecondary}
            multiline
            {...(Platform.OS === 'web' ? { rows: 1 } : null)}
            maxLength={4000}
            style={styles.input}
            accessibilityLabel={placeholder ?? t('messages.room.placeholder')}
          />
          {editing ? null : <IconButton size={42} variant="ghost" icon={stickers ? 'keyboard' : 'sticker'} color={colors.textSecondary} label={stickers ? t('messages.stickers.keyboard') : t('messages.stickers.title')} onPress={toggleStickers} />}
        </View>
        {attachmentsEnabled && !editing && !hasText ? (
          <>
            <IconButton icon="camera" disabled={busy} label={t('messages.attach.camera')} onPress={() => void handle(picker.camera)} />
            <IconButton icon="mic" disabled={busy} label={t('messages.attach.voice')} onPress={record} />
          </>
        ) : (
          <IconButton variant="solid" icon={editing ? 'check' : 'send'} disabled={!hasText} label={t('messages.room.send')} onPress={submit} />
        )}
      </View>
      {stickers && !editing ? <StickerPanel onPick={onSendSticker} /> : null}
    </View>
  );
}
