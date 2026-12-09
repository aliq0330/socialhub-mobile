import { useRouter } from 'expo-router';
import { useState } from 'react';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useFriendsList } from '@/features/friends';
import { Avatar, Button, ErrorState, Icon, ListItem, LoadingState, Notice, Screen, Text, TextField } from '@/shared/components';
import { useQueryClient } from '@tanstack/react-query';

import { MAX_DESCRIPTION, MAX_GROUP_TITLE } from '../domain/validation';
import { chatKeys } from '../hooks/chatQueries';
import { chatServices } from '../services';

/** Name a group and pick the friends to start it with. The server enforces capacity, privacy and friendship. */
export function NewGroupScreen() {
  const t = useT();
  const router = useRouter();
  const queryClient = useQueryClient();
  const friends = useFriendsList();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (id: string) => setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const create = async () => {
    setBusy(true);
    setError(null);
    const result = await chatServices.chat.createGroup({ title, description, memberIds: picked });
    setBusy(false);
    if (!result.ok) return setError(result.error.message);
    void queryClient.invalidateQueries({ queryKey: chatKeys.conversationsAll() });
    router.replace(ROUTES.chat(result.value));
    return undefined;
  };

  return (
    <Screen>
      <TextField label={t('messages.group.nameLabel')} value={title} onChangeText={setTitle} maxLength={MAX_GROUP_TITLE} />
      <TextField label={t('messages.group.descriptionLabel')} value={description} onChangeText={setDescription} maxLength={MAX_DESCRIPTION} multiline />
      <Text variant="subheading">{t('messages.group.pickMembers')} · {t('messages.group.selected', { count: picked.length })}</Text>
      {friends.isPending ? <LoadingState layout="list" count={4} /> : null}
      {friends.isError ? <ErrorState message={friends.error.message} onRetry={() => void friends.refetch()} /> : null}
      {friends.data?.map((f) => (
        <ListItem
          key={f.userId}
          title={f.displayName ?? f.username}
          subtitle={`@${f.username}`}
          leading={<Avatar name={f.displayName ?? f.username} uri={f.avatarUrl} size={40} />}
          trailing={<Icon name={picked.includes(f.userId) ? 'checkmark-circle' : 'ellipse-outline'} size={24} tone={picked.includes(f.userId) ? 'accent' : 'muted'} />}
          onPress={() => toggle(f.userId)}
        />
      ))}
      {error ? <Notice tone="error" message={error} /> : null}
      <Button label={t('messages.group.create')} fullWidth loading={busy} disabled={title.trim().length === 0 || busy} onPress={() => void create()} />
    </Screen>
  );
}
