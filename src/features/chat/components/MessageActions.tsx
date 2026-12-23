import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { ActionList, Sheet, type IconName, type MenuAction as SheetAction } from '@/shared/components';
import { useStyles, type Theme } from '@/core/theme';

import { REACTION_EMOJIS } from '../domain/reactions';
import { ReactionPicture } from './ReactionPicture';
import type { ChatMessage } from '../types';

const createStyles = (t: Theme) => ({
  emojiRow: { flexDirection: 'row' as const, justifyContent: 'space-between' as const },
  emoji: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surfaceSecondary },
  emojiOn: { backgroundColor: t.colors.primarySoft, borderWidth: 1, borderColor: t.colors.primary },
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

  const actions: SheetAction[] = items.map((item) => ({ key: item.action, icon: item.icon, label: item.label, danger: item.danger, onPress: () => onAction(item.action, message) }));
  return (
    <Sheet scroll visible onClose={onClose}>
      {canReact && !deleted ? (
        <View style={styles.emojiRow}>
          {REACTION_EMOJIS.map((emoji) => {
            const on = message.reactions.some((r) => r.emoji === emoji && r.mine);
            return (
              <Pressable key={emoji} accessibilityRole="button" accessibilityLabel={t('messages.actions.react', { emoji })} accessibilityState={{ selected: on }} onPress={() => { onReact(message, emoji); onClose(); }} style={[styles.emoji, on && styles.emojiOn]}>
                <ReactionPicture emoji={emoji} size={38} />
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <ActionList actions={actions} onClose={onClose} />
    </Sheet>
  );
}
