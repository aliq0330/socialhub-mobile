import type { ReactNode } from 'react';

import { formatDate, formatTime, useT } from '@/core/i18n';
import { ContextMenu, type IconName, type MenuAction as Row, type MenuAnchor } from '@/shared/components';

import { canCopy } from '../services/fileActions';
import type { ChatMessage } from '../types';
import { REACTION_BAR_HEIGHT, ReactionBar } from './ReactionBar';

export type MessageAction = 'reply' | 'copy' | 'edit' | 'delete' | 'pin' | 'unpin' | 'report';

interface Props {
  message: ChatMessage;
  anchor: MenuAnchor;
  /** The message itself, drawn again over the blurred room. */
  children: ReactNode;
  align: 'left' | 'right';
  mine: boolean;
  canModerate: boolean;
  canReply: boolean;
  canReact: boolean;
  onClose(): void;
  onReact(message: ChatMessage, emoji: string): void;
  onAction(action: MessageAction, message: ChatMessage): void;
}

/** What a long press on a message opens: the moving reactions over it and what the person may do under it. The server re-checks every action. */
export function MessageActions({ message, anchor, children, align, mine, canModerate, canReply, canReact, onClose, onReact, onAction }: Props) {
  const t = useT();
  const deleted = message.deletedAt !== null;
  const items: Array<{ action: MessageAction; icon: IconName; label: string; danger?: boolean }> = [];
  if (!deleted) {
    if (canReply) items.push({ action: 'reply', icon: 'reply', label: t('messages.actions.reply') });
    if (canCopy(message)) items.push({ action: 'copy', icon: 'copy', label: t('messages.actions.copy') });
    if (mine && canReply && message.type === 'text' && !message.sticker && !message.attached) items.push({ action: 'edit', icon: 'pen', label: t('messages.actions.edit') });
    if (canModerate) items.push({ action: message.pinnedAt ? 'unpin' : 'pin', icon: 'pushpin', label: message.pinnedAt ? t('messages.actions.unpin') : t('messages.actions.pin') });
    if (mine || canModerate) items.push({ action: 'delete', icon: 'trash', label: t('messages.actions.delete'), danger: true });
    if (!mine) items.push({ action: 'report', icon: 'flag', label: t('messages.actions.report'), danger: true });
  }
  const actions: Row[] = items.map((item) => ({ key: item.action, icon: item.icon, label: item.label, danger: item.danger, onPress: () => onAction(item.action, message) }));
  const today = new Date(message.createdAt).toDateString() === new Date().toDateString();
  return (
    <ContextMenu
      anchor={anchor}
      align={align}
      header={today ? formatTime(message.createdAt) : `${formatDate(message.createdAt, 'dayMonth')} ${formatTime(message.createdAt)}`}
      actions={actions}
      onClose={onClose}
      barHeight={REACTION_BAR_HEIGHT}
      bar={
        canReact && !deleted ? (
          <ReactionBar
            reactions={message.reactions}
            onPick={(emoji) => {
              onClose();
              onReact(message, emoji);
            }}
          />
        ) : undefined
      }
    >
      {children}
    </ContextMenu>
  );
}
