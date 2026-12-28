import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { formatRelative, useT } from '@/core/i18n';
import { Avatar, Button, EmptyState, ListItem, Notice, Sheet, Text, TextField } from '@/shared/components';

import { personLabel } from '../services/mappers';
import type { Person } from '../types';
import { useModerationUser } from '../hooks/useModeration';

/** One person as a list row: avatar, name, @username and an optional right side. */
export function PersonLine({ person, subtitle, trailing, onPress }: { person: Person | null; subtitle?: string; trailing?: ReactNode; onPress?: () => void }) {
  const name = personLabel(person);
  return (
    <ListItem
      leading={<Avatar name={name} userId={person?.id} uri={person?.avatarUrl ?? null} size={36} />}
      title={name}
      subtitle={subtitle ?? (person?.username ? `@${person.username}` : undefined)}
      trailing={trailing}
      onPress={onPress}
    />
  );
}

/** "Load more" for an infinite list. */
export function MoreButton({ visible, loading, onPress }: { visible: boolean; loading: boolean; onPress: () => void }) {
  const t = useT();
  if (!visible) return null;
  return <Button label={t('moderation.common.more')} variant="secondary" loading={loading} onPress={onPress} />;
}

/** The "who / when" line under a log entry. */
export function byLine(actor: Person | null, at: string): string {
  return `${personLabel(actor)} · ${formatRelative(at)}`;
}

/** Shown instead of a screen when there is no signed-in account on a configured backend. */
export function SignInRequired() {
  const t = useT();
  return <EmptyState icon="log-in-outline" title={t('moderation.signInRequired')} />;
}

/** Wraps a screen body: nothing to show without a live account. */
export function LiveOnly({ children }: { children: ReactNode }) {
  const { live } = useModerationUser();
  return live ? <>{children}</> : <SignInRequired />;
}

export interface TextPromptProps {
  visible: boolean;
  title: string;
  message?: string;
  label: string;
  confirmLabel: string;
  min: number;
  max: number;
  destructive?: boolean;
  loading?: boolean;
  error?: string | null;
  onConfirm: (text: string) => void;
  onClose: () => void;
  children?: ReactNode;
}

/** A sheet that asks for a reason (or a note, a decision) before an action. The server checks the same length limits. */
export function TextPrompt({ visible, title, message, label, confirmLabel, min, max, destructive, loading, error, onConfirm, onClose, children }: TextPromptProps) {
  const t = useT();
  const [text, setText] = useState('');
  useEffect(() => {
    if (!visible) setText('');
  }, [visible]);
  const len = text.trim().length;
  return (
    <Sheet scroll visible={visible} title={title} onClose={onClose}>
      <View style={{ gap: 12 }}>
        {message ? <Text variant="body" tone="secondary">{message}</Text> : null}
        {children}
        <TextField label={label} value={text} onChangeText={setText} multiline maxLength={max}
          helper={t('moderation.common.lengthHint', { min, max })} />
        {error ? <Notice tone="error" message={error} /> : null}
        <Button label={confirmLabel} fullWidth variant={destructive ? 'secondary' : 'primary'} disabled={len < min || len > max} loading={loading}
          onPress={() => onConfirm(text.trim())} />
      </View>
    </Sheet>
  );
}
