import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useFriends, type Friend } from '@/features/friends';
import { Avatar, Button, Check, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, LoadMore, Notice, Screen, SearchField, Text, TextField } from '@/shared/components';
import { useSettled } from '@/shared/paging';

import { MAX_GROUP_TITLE } from '../domain/validation';
import { syncConversations } from '../hooks/conversationSync';
import { chatServices } from '../services';

/** Name a group and pick the friends to start it with. The server enforces capacity, privacy and friendship. */
export function NewGroupScreen() {
  const t = useT();
  const router = useRouter();
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [term, setTerm] = useState('');
  const needle = useSettled(term).trim();
  const friends = useFriends(needle);
  // The people themselves, not their ids: a search leaves them out of the list, and their names stay on the chips.
  const [chosen, setChosen] = useState<Friend[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isPicked = (id: string) => chosen.some((f) => f.userId === id);
  const toggle = (friend: Friend) => setChosen((cur) => (cur.some((f) => f.userId === friend.userId) ? cur.filter((f) => f.userId !== friend.userId) : [...cur, friend]));
  const create = async () => {
    setBusy(true);
    setError(null);
    const result = await chatServices.chat.createGroup({ title, description: '', memberIds: chosen.map((f) => f.userId) });
    setBusy(false);
    if (!result.ok) return setError(result.error.message);
    void syncConversations(queryClient, [result.value]);
    router.replace(ROUTES.chat(result.value));
    return undefined;
  };

  const list = friends.data ?? [];

  return (
    <Screen
      gap={12}
      footer={<Button label={t('messages.group.createCount', { count: chosen.length })} loading={busy} disabled={title.trim().length === 0} onPress={() => void create()} />}
    >
      <TextField label={t('messages.group.nameLabel')} icon="people" value={title} onChangeText={setTitle} maxLength={MAX_GROUP_TITLE} />
      {chosen.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {chosen.map((f) => (
            <Pressable key={f.userId} accessibilityRole="button" accessibilityLabel={t('messages.group.unpick', { name: f.displayName ?? f.username })} hitSlop={8} onPress={() => toggle(f)} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.primary }}>
              <Text variant="captionStrong" style={{ fontSize: 11, lineHeight: 14, color: colors.onPrimary }}>
                {(f.displayName ?? f.username).split(/\s+/)[0]} ×
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <SearchField value={term} onChangeText={setTerm} placeholder={t('messages.group.searchPeople')} />
      {friends.isPending ? <LoadingState layout="list" count={4} /> : null}
      {friends.isError ? <ErrorState message={friends.error.message} onRetry={() => void friends.refetch()} /> : null}
      {friends.data && list.length === 0 ? (
        needle === '' ? (
          <EmptyState icon="people-outline" title={t('messages.newChat.noFriends')} description={t('messages.group.noFriendsText')} actionLabel={t('messages.newChat.findPeople')} onAction={() => router.push(ROUTES.findFriends)} />
        ) : (
          <EmptyState icon="search" title={t('messages.group.nobodyFound')} />
        )
      ) : null}
      {list.length > 0 ? (
        <ListGroup>
          {list.map((f) => (
            <ListRow
              key={f.userId}
              leading={<Avatar name={f.displayName ?? f.username} userId={f.userId} uri={f.avatarUrl} size={44} />}
              title={f.displayName ?? f.username}
              subtitle={`@${f.username}`}
              trailing={<Check checked={isPicked(f.userId)} kind="radio" size={26} />}
              chevron={false}
              accessibilityLabel={f.displayName ?? f.username}
              onPress={() => toggle(f)}
            />
          ))}
        </ListGroup>
      ) : null}
      <LoadMore query={friends} />
      {error ? <Notice tone="error" message={error} /> : null}
    </Screen>
  );
}
