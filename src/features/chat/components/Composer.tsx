import { useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { Icon, Text } from '@/shared/components';
import { useStyles, useTheme, type Theme } from '@/core/theme';

import { useMediaPicker, type PickResult } from '../hooks/useMediaPicker';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import type { ChatMessage, PickedFile } from '../types';

const createStyles = (t: Theme) => ({
  wrap: { borderTopWidth: 1, borderTopColor: t.colors.border, backgroundColor: t.colors.background, paddingHorizontal: t.spacing.md, paddingTop: t.spacing.sm, paddingBottom: t.spacing.sm, gap: t.spacing.xs },
  context: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, paddingHorizontal: t.spacing.sm, paddingVertical: t.spacing.xs, borderLeftWidth: 3, borderLeftColor: t.colors.primary, backgroundColor: t.colors.surfaceSecondary, borderRadius: t.radius.sm },
  row: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: t.spacing.sm },
  input: { flex: 1, minHeight: t.layout.minTouchTarget, maxHeight: 120, borderRadius: t.radius.xl, borderWidth: 1, borderColor: t.colors.border, backgroundColor: t.colors.surface, paddingHorizontal: t.spacing.lg, paddingTop: 11, paddingBottom: 11, color: t.colors.text, fontSize: 15 },
  round: { width: t.layout.minTouchTarget, height: t.layout.minTouchTarget, borderRadius: t.layout.minTouchTarget / 2, alignItems: 'center' as const, justifyContent: 'center' as const },
  send: { backgroundColor: t.colors.primary },
  menu: { flexDirection: 'row' as const, gap: t.spacing.sm, paddingBottom: t.spacing.xs },
  menuItem: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.xs, paddingHorizontal: t.spacing.md, height: 36, borderRadius: t.radius.pill, backgroundColor: t.colors.surfaceSecondary },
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
        <Pressable accessibilityRole="button" accessibilityLabel={t('messages.attach.cancelRecording')} onPress={() => void stopAndSend(false)} style={styles.round}>
          <Icon name="trash-outline" tone="danger" />
        </Pressable>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="radio-button-on" size={14} tone="danger" />
          <Text variant="bodyStrong">{t('messages.attach.recording', { time: clock })}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('messages.attach.stopRecording')} onPress={() => void stopAndSend(true)} style={[styles.round, styles.send]}>
          <Icon name="send" size={20} color={colors.onPrimary} />
        </Pressable>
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
          <Pressable accessibilityRole="button" style={styles.menuItem} onPress={() => void handle(picker.library)}><Icon name="images-outline" size={16} tone="accent" /><Text variant="captionStrong">{t('messages.attach.photo')}</Text></Pressable>
          <Pressable accessibilityRole="button" style={styles.menuItem} onPress={() => void handle(picker.camera)}><Icon name="camera-outline" size={16} tone="accent" /><Text variant="captionStrong">{t('messages.attach.camera')}</Text></Pressable>
          <Pressable accessibilityRole="button" style={styles.menuItem} onPress={() => void handle(picker.file)}><Icon name="document-outline" size={16} tone="accent" /><Text variant="captionStrong">{t('messages.attach.file')}</Text></Pressable>
        </View>
      ) : null}
      <View style={styles.row}>
        {attachmentsEnabled && !editing ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('messages.room.attach')} onPress={() => setMenu((v) => !v)} style={styles.round}>
            {busy ? <ActivityIndicator color={colors.primary} /> : <Icon name={menu ? 'close' : 'add-circle-outline'} size={26} tone="accent" />}
          </Pressable>
        ) : null}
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
        {hasText ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('messages.room.send')} onPress={submit} style={[styles.round, styles.send]}>
            <Icon name={editing ? 'checkmark' : 'send'} size={20} color={colors.onPrimary} />
          </Pressable>
        ) : attachmentsEnabled && !editing ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('messages.attach.voice')} onPress={() => void voice.start().then((problem) => { if (problem) onProblem(problem); })} style={styles.round}>
            <Icon name="mic-outline" size={24} tone="accent" />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
