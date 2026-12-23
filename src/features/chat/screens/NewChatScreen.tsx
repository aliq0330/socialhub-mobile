import { useRouter } from 'expo-router';
import { useState } from 'react';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useFriendsList } from '@/features/friends';
import { Avatar, Button, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, Notice, Screen, SearchField, Sheet, Text, TextField } from '@/shared/components';

import { inviteTokenIn } from '../domain/roomInvite';
import { MAX_GROUP_MEMBERS } from '../domain/validation';
import { chatServices } from '../services';

/** Pick a friend to message (opens the one direct conversation), start a group, or follow a group invite link. */
export function NewChatScreen() {
  const t = useT();
  const router = useRouter();
  const { colors } = useTheme();
  const friends = useFriendsList();
  const [term, setTerm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pasting, setPasting] = useState(false);
  const [link, setLink] = useState('');

  const open = async (userId: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await chatServices.chat.startDirect(userId);
    setBusy(false);
    if (result.ok) router.replace(ROUTES.chat(result.value));
    else setError(result.error.message);
  };
  const follow = () => {
    const token = inviteTokenIn(link);
    if (!token) return;
    setPasting(false);
    router.push(ROUTES.chatJoin(token));
  };

  const needle = term.trim().toLowerCase();
  const list = (friends.data ?? []).filter((f) => !needle || (f.displayName ?? '').toLowerCase().includes(needle) || f.username.toLowerCase().includes(needle));

  return (
    <Screen gap={12}>
      <SearchField value={term} onChangeText={setTerm} placeholder={t('messages.newChat.searchFriends')} />
      <ListGroup>
        <ListRow icon="people" iconColor={colors.accents[0]} title={t('messages.newChat.newGroup')} subtitle={t('messages.newChat.atMost', { count: MAX_GROUP_MEMBERS })} onPress={() => router.push(ROUTES.chatNewGroup)} />
        <ListRow icon="mail" iconColor={colors.accents[1]} title={t('messages.newChat.joinByLink')} onPress={() => setPasting(true)} />
      </ListGroup>
      {error ? <Notice tone="error" message={error} /> : null}
      {friends.isPending ? <LoadingState layout="list" count={4} /> : null}
      {friends.isError ? <ErrorState message={friends.error.message} onRetry={() => void friends.refetch()} /> : null}
      {friends.data && friends.data.length === 0 ? (
        <EmptyState icon="people-outline" title={t('messages.newChat.noFriends')} description={t('messages.newChat.noFriendsText')} actionLabel={t('messages.newChat.findPeople')} onAction={() => router.push(ROUTES.findFriends)} />
      ) : null}
      {friends.data && friends.data.length > 0 && list.length === 0 ? <Text tone="muted">{t('messages.newChat.noMatch')}</Text> : null}
      {list.length > 0 ? (
        <ListGroup title={t('common.shared.friends')}>
          {list.map((f) => (
            <ListRow
              key={f.userId}
              leading={<Avatar name={f.displayName ?? f.username} userId={f.userId} uri={f.avatarUrl} size={44} />}
              title={f.displayName ?? f.username}
              subtitle={`@${f.username}`}
              chevron={false}
              onPress={() => void open(f.userId)}
            />
          ))}
        </ListGroup>
      ) : null}
      <Sheet scroll visible={pasting} title={t('messages.newChat.joinByLink')} onClose={() => setPasting(false)}>
        <TextField label={t('messages.newChat.inviteLink')} value={link} onChangeText={setLink} autoCapitalize="none" autoCorrect={false} />
        <Button label={t('messages.newChat.openInvite')} disabled={inviteTokenIn(link) === null} onPress={follow} />
      </Sheet>
    </Screen>
  );
}
