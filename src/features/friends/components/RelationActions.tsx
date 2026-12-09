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
import { useT } from '@/core/i18n';

/** The one set of buttons for "what can I do with this person", driven by their relationship to you. */
export function RelationActions({ userId, name }: { userId: string; name: string }) {
  const t = useT();
  const relationship = useRelationship(userId);
  const send = useSendFriendRequest();
  const respond = useRespondToRequest();
  const cancel = useCancelRequest();
  const remove = useRemoveFriend();
  const block = useBlockUser();
  const unblock = useUnblockUser();

  const failure = [send, respond, cancel, remove, block, unblock].find((m) => m.isError)?.error;
  const busy = [send, respond, cancel, remove, block, unblock].some((m) => m.isPending);

  if (relationship.isPending) return <Button label={t('friends.relationActions.loading')} variant="secondary" fullWidth disabled />;
  if (relationship.isError || !relationship.data) {
    return <Button label={t('common.shared.retry')} icon="refresh" variant="secondary" fullWidth onPress={() => void relationship.refetch()} />;
  }
  const { relation, requestId } = relationship.data;
  if (relation === 'self') return null;
  if (relation === 'unavailable') return <Notice tone="info" message={t('friends.relationActions.cannotInteractProfile')} />;

  const confirmRemove = () =>
    Alert.alert(t('friends.relationActions.remove', { name }), t('friends.relationActions.longerFriendsSendNewRequest'), [
      { text: t('common.shared.cancel'), style: 'cancel' },
      { text: t('common.shared.remove'), style: 'destructive', onPress: () => remove.mutate(userId) },
    ]);
  const confirmBlock = () =>
    Alert.alert(t('friends.relationActions.block', { name }), t('friends.relationActions.theyAbleFindContactAny'), [
      { text: t('common.shared.cancel'), style: 'cancel' },
      { text: t('friends.relationActions.block2'), style: 'destructive', onPress: () => block.mutate(userId) },
    ]);

  return (
    <View style={{ gap: 8 }}>
      {relation === 'none' ? <Button label={t('friends.relationActions.addFriend')} icon="person-add-outline" fullWidth loading={send.isPending} disabled={busy} onPress={() => send.mutate(userId)} /> : null}
      {relation === 'outgoing' && requestId ? <Button label={t('friends.relationActions.cancelRequest')} icon="close-outline" variant="secondary" fullWidth loading={cancel.isPending} disabled={busy} onPress={() => cancel.mutate(requestId)} /> : null}
      {relation === 'incoming' && requestId ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button label={t('common.shared.accept')} icon="checkmark" fullWidth disabled={busy} onPress={() => respond.mutate({ requestId, accept: true })} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label={t('common.shared.decline')} variant="secondary" fullWidth disabled={busy} onPress={() => respond.mutate({ requestId, accept: false })} />
          </View>
        </View>
      ) : null}
      {relation === 'friends' ? <Button label={t('friends.relationActions.friendsRemove')} icon="people-outline" variant="secondary" fullWidth disabled={busy} onPress={confirmRemove} /> : null}
      {relation === 'blocked' ? <Button label={t('common.shared.unblock')} icon="lock-open-outline" variant="secondary" fullWidth loading={unblock.isPending} onPress={() => unblock.mutate(userId)} /> : null}
      {relation !== 'blocked' ? <Button label={t('friends.relationActions.block2')} icon="ban-outline" variant="ghost" fullWidth disabled={busy} onPress={confirmBlock} /> : null}
      {failure ? <Notice tone="error" message={errorMessageOf(failure)} /> : null}
    </View>
  );
}
