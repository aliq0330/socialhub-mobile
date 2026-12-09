import { Modal, Pressable } from 'react-native';

import { useT } from '@/core/i18n';
import { Icon, Text } from '@/shared/components';
import { useStyles, type Theme } from '@/core/theme';

import type { ConversationState } from '../services/chatService';
import type { Conversation } from '../types';

const createStyles = (t: Theme) => ({
  backdrop: { flex: 1, backgroundColor: t.colors.overlay, justifyContent: 'flex-end' as const },
  sheet: { backgroundColor: t.colors.surface, borderTopLeftRadius: t.radius.xl, borderTopRightRadius: t.radius.xl, padding: t.spacing.lg, paddingBottom: t.spacing.xxxl, gap: t.spacing.xs },
  item: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md, minHeight: t.layout.minTouchTarget },
});

/** Long-press menu of a conversation row: mute, pin, archive. */
export function ConversationMenu({ conversation, onClose, onChange }: { conversation: Conversation | null; onClose(): void; onChange(conversation: Conversation, state: ConversationState): void }) {
  const styles = useStyles(createStyles);
  const t = useT();
  if (!conversation) return null;
  const items = [
    { key: 'mute', icon: conversation.isMuted ? 'notifications-outline' : 'notifications-off-outline', label: conversation.isMuted ? t('messages.list.unmute') : t('messages.list.mute'), state: { muted: !conversation.isMuted } },
    { key: 'pin', icon: 'pin-outline', label: conversation.isPinned ? t('messages.list.unpin') : t('messages.list.pin'), state: { pinned: !conversation.isPinned } },
    { key: 'archive', icon: 'archive-outline', label: conversation.archivedAt ? t('messages.list.unarchive') : t('messages.list.archive'), state: { archived: conversation.archivedAt === null } },
  ] as const;
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('messages.actions.close')}>
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <Text variant="heading" numberOfLines={1} style={{ marginBottom: 4 }}>{conversation.title}</Text>
          {items.map((item) => (
            <Pressable key={item.key} accessibilityRole="button" style={styles.item} onPress={() => { onChange(conversation, item.state); onClose(); }}>
              <Icon name={item.icon} size={22} />
              <Text variant="bodyStrong">{item.label}</Text>
            </Pressable>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
