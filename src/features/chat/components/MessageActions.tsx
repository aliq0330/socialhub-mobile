import { Modal, Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { Icon, Text, type IconName } from '@/shared/components';
import { useStyles, type Theme } from '@/core/theme';

import { REACTION_EMOJIS } from '../domain/reactions';
import type { ChatMessage } from '../types';

const createStyles = (t: Theme) => ({
  backdrop: { flex: 1, backgroundColor: t.colors.overlay, justifyContent: 'flex-end' as const },
  sheet: { backgroundColor: t.colors.surface, borderTopLeftRadius: t.radius.xl, borderTopRightRadius: t.radius.xl, padding: t.spacing.lg, paddingBottom: t.spacing.xxxl, gap: t.spacing.sm },
  emojiRow: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, paddingBottom: t.spacing.sm },
  emoji: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surfaceSecondary },
  emojiOn: { backgroundColor: t.colors.primarySoft, borderWidth: 1, borderColor: t.colors.primary },
  action: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md, minHeight: t.layout.minTouchTarget },
});

export type MessageAction = 'reply' | 'copy' | 'edit' | 'delete' | 'pin' | 'unpin' | 'report';

interface Props {
  message: ChatMessage | null;
  mine: boolean;
  canModerate: boolean;
  canEdit: boolean;
  canReact: boolean;
  onClose(): void;
  onReact(message: ChatMessage, emoji: string): void;
  onAction(action: MessageAction, message: ChatMessage): void;
}

/** Bottom sheet for one message: the seven reactions plus what the person may do. The server re-checks every action. */
export function MessageActions({ message, mine, canModerate, canEdit, canReact, onClose, onReact, onAction }: Props) {
  const styles = useStyles(createStyles);
  const t = useT();
  if (!message) return null;

  const deleted = message.deletedAt !== null;
  const items: Array<{ action: MessageAction; icon: IconName; label: string; danger?: boolean }> = [];
  if (!deleted) {
    items.push({ action: 'reply', icon: 'arrow-undo-outline', label: t('messages.actions.reply') });
    if (message.content) items.push({ action: 'copy', icon: 'copy-outline', label: t('messages.actions.copy') });
    if (mine && canEdit && message.type === 'text') items.push({ action: 'edit', icon: 'create-outline', label: t('messages.actions.edit') });
    if (canModerate) items.push({ action: message.pinnedAt ? 'unpin' : 'pin', icon: 'pin-outline', label: message.pinnedAt ? t('messages.actions.unpin') : t('messages.actions.pin') });
    if (mine || canModerate) items.push({ action: 'delete', icon: 'trash-outline', label: t('messages.actions.delete'), danger: true });
    if (!mine) items.push({ action: 'report', icon: 'flag-outline', label: t('messages.actions.report'), danger: true });
  }

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('messages.actions.close')}>
        <Pressable style={styles.sheet} onPress={() => undefined}>
          {canReact && !deleted ? (
            <View style={styles.emojiRow}>
              {REACTION_EMOJIS.map((emoji) => {
                const on = message.reactions.some((r) => r.emoji === emoji && r.mine);
                return (
                  <Pressable key={emoji} accessibilityRole="button" accessibilityLabel={t('messages.actions.react', { emoji })} accessibilityState={{ selected: on }} onPress={() => { onReact(message, emoji); onClose(); }} style={[styles.emoji, on && styles.emojiOn]}>
                    <Text variant="subheading">{emoji}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {items.map((item) => (
            <Pressable key={item.action} accessibilityRole="button" onPress={() => { onAction(item.action, message); onClose(); }} style={styles.action}>
              <Icon name={item.icon} size={22} tone={item.danger ? 'danger' : 'primary'} />
              <Text variant="bodyStrong" tone={item.danger ? 'danger' : 'primary'}>{item.label}</Text>
            </Pressable>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
