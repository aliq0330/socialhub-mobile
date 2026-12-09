import { Alert, View } from 'react-native';

import { Button, Notice } from '@/shared/components';

import {
  errorMessageOf,
  useBlockUser,
  useCancelRequest,
  useRelationship,
  useRemoveFriend,
  useRespondToRequest,
  useSendFriendRequest,
  useUnblockUser,
} from '../hooks/friendQueries';

/** The one set of buttons for "what can I do with this person", driven by their relationship to you. */
export function RelationActions({ userId, name }: { userId: string; name: string }) {
  const relationship = useRelationship(userId);
  const send = useSendFriendRequest();
  const respond = useRespondToRequest();
  const cancel = useCancelRequest();
  const remove = useRemoveFriend();
  const block = useBlockUser();
  const unblock = useUnblockUser();

  const failure = [send, respond, cancel, remove, block, unblock].find((m) => m.isError)?.error;
  const busy = [send, respond, cancel, remove, block, unblock].some((m) => m.isPending);

  if (relationship.isPending) return <Button label="Loading…" variant="secondary" fullWidth disabled />;
  if (relationship.isError || !relationship.data) {
    return <Button label="Retry" icon="refresh" variant="secondary" fullWidth onPress={() => void relationship.refetch()} />;
  }
  const { relation, requestId } = relationship.data;
  if (relation === 'self') return null;
  if (relation === 'unavailable') return <Notice tone="info" message="You cannot interact with this profile." />;

  const confirmRemove = () =>
    Alert.alert(`Remove ${name}?`, 'You will no longer be friends. You can send a new request later.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => remove.mutate(userId) },
    ]);
  const confirmBlock = () =>
    Alert.alert(`Block ${name}?`, 'They will not be able to find you or contact you, and any friendship or request ends.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: () => block.mutate(userId) },
    ]);

  return (
    <View style={{ gap: 8 }}>
      {relation === 'none' ? <Button label="Add friend" icon="person-add-outline" fullWidth loading={send.isPending} disabled={busy} onPress={() => send.mutate(userId)} /> : null}
      {relation === 'outgoing' && requestId ? <Button label="Cancel request" icon="close-outline" variant="secondary" fullWidth loading={cancel.isPending} disabled={busy} onPress={() => cancel.mutate(requestId)} /> : null}
      {relation === 'incoming' && requestId ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button label="Accept" icon="checkmark" fullWidth disabled={busy} onPress={() => respond.mutate({ requestId, accept: true })} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="Decline" variant="secondary" fullWidth disabled={busy} onPress={() => respond.mutate({ requestId, accept: false })} />
          </View>
        </View>
      ) : null}
      {relation === 'friends' ? <Button label="Friends · Remove" icon="people-outline" variant="secondary" fullWidth disabled={busy} onPress={confirmRemove} /> : null}
      {relation === 'blocked' ? <Button label="Unblock" icon="lock-open-outline" variant="secondary" fullWidth loading={unblock.isPending} onPress={() => unblock.mutate(userId)} /> : null}
      {relation !== 'blocked' ? <Button label="Block" icon="ban-outline" variant="ghost" fullWidth disabled={busy} onPress={confirmBlock} /> : null}
      {failure ? <Notice tone="error" message={errorMessageOf(failure)} /> : null}
    </View>
  );
}
