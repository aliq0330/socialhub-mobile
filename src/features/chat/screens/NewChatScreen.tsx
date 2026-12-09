import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useFriendsList } from '@/features/friends';
import { Avatar, Button, ErrorState, EmptyState, Icon, ListItem, LoadingState, Notice, Screen, Text, TextField } from '@/shared/components';

import { chatServices } from '../services';

/** Pick a friend to message (creates or opens the one canonical direct conversation) or start a new group. */
export function NewChatScreen() {
  const t = useT();
  const router = useRouter();
  const friends = useFriendsList();
  const [term, setTerm] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = async (userId: string) => {
    setBusy(userId);
    setError(null);
    const result = await chatServices.chat.startDirect(userId);
    setBusy(null);
    if (result.ok) router.replace(ROUTES.chat(result.value));
    else setError(result.error.message);
  };

  const needle = term.trim().toLowerCase();
  const list = (friends.data ?? []).filter((f) => !needle || (f.displayName ?? '').toLowerCase().includes(needle) || f.username.toLowerCase().includes(needle));

  return (
    <Screen>
      <Pressable accessibilityRole="button" onPress={() => router.push(ROUTES.chatNewGroup)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 }}>
        <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="people-circle-outline" size={40} tone="accent" />
        </View>
        <Text variant="bodyStrong">{t('messages.newChat.newGroup')}</Text>
      </Pressable>
      <TextField label={t('messages.newChat.searchFriends')} placeholder={t('messages.newChat.searchFriends')} value={term} onChangeText={setTerm} autoCapitalize="none" autoCorrect={false} />
      {error ? <Notice tone="error" message={error} /> : null}
      {friends.isPending ? <LoadingState layout="list" count={4} /> : null}
      {friends.isError ? <ErrorState message={friends.error.message} onRetry={() => void friends.refetch()} /> : null}
      {friends.data && friends.data.length === 0 ? (
        <EmptyState icon="people-outline" title={t('messages.newChat.noFriends')} description={t('messages.newChat.noFriendsText')} actionLabel={t('messages.newChat.findPeople')} onAction={() => router.push(ROUTES.findFriends)} />
      ) : null}
      {friends.data && friends.data.length > 0 && list.length === 0 ? <Text tone="muted">{t('messages.newChat.noMatch')}</Text> : null}
      {list.map((f) => (
        <ListItem
          key={f.userId}
          title={f.displayName ?? f.username}
          subtitle={`@${f.username}`}
          leading={<Avatar name={f.displayName ?? f.username} uri={f.avatarUrl} size={44} online={f.online} />}
          trailing={busy === f.userId ? <Text variant="caption" tone="muted">…</Text> : <Button label={t('messages.newChat.startChat', { name: f.displayName ?? f.username })} compact variant="secondary" onPress={() => void open(f.userId)} />}
          onPress={() => void open(f.userId)}
        />
      ))}
    </Screen>
  );
}
