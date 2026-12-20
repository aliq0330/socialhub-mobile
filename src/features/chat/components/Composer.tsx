import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { Chip, GlassSurface, IconButton, Icon, Text } from '@/shared/components';
import { useStyles, useTheme, type Theme } from '@/core/theme';

import { useMediaPicker, type PickResult } from '../hooks/useMediaPicker';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import type { ChatMessage, PickedFile } from '../types';

const createStyles = (t: Theme) => ({
  wrap: { borderTopWidth: 1, borderTopColor: t.colors.border, backgroundColor: t.colors.background, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 10, gap: t.spacing.xs },
  context: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, paddingHorizontal: t.spacing.sm, paddingVertical: t.spacing.xs, borderLeftWidth: 3, borderLeftColor: t.colors.primary, backgroundColor: t.colors.surfaceSecondary, borderRadius: t.radius.sm },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  input: { minHeight: 44, maxHeight: 120, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, color: t.colors.text, fontSize: 15 },
  menu: { flexDirection: 'row' as const, gap: t.spacing.sm, paddingBottom: t.spacing.xs },
});

interface Props {
  disabled?: boolean;
  disabledReason?: string;
  replyTo: ChatMessage | null;
  editing: ChatMessage | null;
  onCancelContext(): void;
  onSendText(text: string): void;
  onSendFile(file: PickedFile, type: 'image' | 'video' | 'audio' | 'file'): void;
  onSubmitEdit(text: string): void;
  onTyping(hasText: boolean): void;
  onProblem(message: string): void;
  /** Which kinds of attachment this build can really send. Demo mode sends text only. */
  attachmentsEnabled: boolean;
}

/** Text input with reply/edit context, attachment menu (library, camera, file) and voice recording. */
export function Composer({ disabled, disabledReason, replyTo, editing, onCancelContext, onSendText, onSendFile, onSubmitEdit, onTyping, onProblem, attachmentsEnabled }: Props) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const t = useT();
  const picker = useMediaPicker();
  const voice = useVoiceRecorder();
  const [text, setText] = useState('');
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);

  // Editing fills the box with the old text once.
  const [editingId, setEditingId] = useState<string | null>(null);
  if ((editing?.id ?? null) !== editingId) {
    setEditingId(editing?.id ?? null);
    setText(editing?.content ?? '');
  }

  if (disabled) {
    return (
      <View style={styles.wrap}>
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
      <View style={[styles.wrap, styles.row, { alignItems: 'center' }]}>
        <IconButton variant="glass" shape="round" icon="trash-outline" color={colors.danger} label={t('messages.attach.cancelRecording')} onPress={() => void stopAndSend(false)} />
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="radio-button-on" size={14} tone="danger" />
          <Text variant="bodyStrong">{t('messages.attach.recording', { time: clock })}</Text>
        </View>
        <IconButton variant="solid" shape="round" icon="send" label={t('messages.attach.stopRecording')} onPress={() => void stopAndSend(true)} />
      </View>
    );
  }

  const hasText = text.trim().length > 0;
  return (
    <View style={styles.wrap}>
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
        </View>
      ) : null}
      <View style={styles.row}>
        {attachmentsEnabled && !editing ? (
          <IconButton variant="glass" shape="round" icon={menu ? 'close' : 'plus'} color={colors.primary} busy={busy} label={t('messages.room.attach')} onPress={() => setMenu((v) => !v)} />
        ) : null}
        <GlassSurface radius={22} style={{ flex: 1 }}>
        <TextInput
          value={text}
          onChangeText={change}
          placeholder={t('messages.room.placeholder')}
          placeholderTextColor={colors.textMuted}
          multiline
          maxLength={4000}
          style={styles.input}
          accessibilityLabel={t('messages.room.placeholder')}
        />
        </GlassSurface>
        {hasText ? (
          <IconButton variant="solid" shape="round" icon={editing ? 'check' : 'arrow-up'} label={t('messages.room.send')} onPress={submit} />
        ) : attachmentsEnabled && !editing ? (
          <IconButton variant="glass" shape="round" icon="mic" label={t('messages.attach.voice')} onPress={() => void voice.start().then((problem) => { if (problem) onProblem(problem); })} />
        ) : null}
      </View>
    </View>
  );
}
