import { Alert } from 'react-native';

import { useT } from '@/core/i18n';
import type { PublicProfileSectionProps } from '@/features/account/public';
import { Button } from '@/shared/components';

import { errorMessageOf, useBlockUser, useCancelRequest, useRelationship, useRemoveFriend, useRespondToRequest, useSendFriendRequest, useUnblockUser } from '../hooks/friendQueries';

const failed = (e: unknown) => Alert.alert(errorMessageOf(e));

/** The one button beside "send a message" on someone's profile: what my relationship to them is, and the next step. */
export function FriendshipButton({ userId, username, isMine }: PublicProfileSectionProps) {
  const t = useT();
  const relationship = useRelationship(userId);
  const send = useSendFriendRequest();
  const respond = useRespondToRequest();
  const cancel = useCancelRequest();
  const remove = useRemoveFriend();
  if (isMine) return null;

  if (relationship.isPending) return <Button label={t('friends.relationActions.loading')} variant="secondary" flex disabled />;
  if (relationship.isError || !relationship.data) return <Button label={t('common.shared.retry')} icon="refresh" variant="secondary" flex onPress={() => void relationship.refetch()} />;
  const { relation, requestId } = relationship.data;

  if (relation === 'friends') {
    const confirm = () =>
      Alert.alert(t('friends.relationActions.remove', { name: username }), t('friends.relationActions.longerFriendsSendNewRequest'), [
        { text: t('common.shared.cancel'), style: 'cancel' },
        { text: t('common.shared.remove'), style: 'destructive', onPress: () => remove.mutate(userId, { onError: failed }) },
      ]);
    return <Button label={t('friends.relationActions.youAreFriends')} icon="check" variant="secondary" flex loading={remove.isPending} onPress={confirm} />;
  }
  if (relation === 'none') return <Button label={t('friends.relationActions.addFriend')} icon="person-add-outline" variant="secondary" flex loading={send.isPending} onPress={() => send.mutate(userId, { onError: failed })} />;
  if (relation === 'outgoing' && requestId) return <Button label={t('friends.relationActions.cancelRequest')} icon="close" variant="secondary" flex loading={cancel.isPending} onPress={() => cancel.mutate(requestId, { onError: failed })} />;
  if (relation === 'incoming' && requestId) return <Button label={t('common.shared.accept')} icon="check" variant="secondary" flex loading={respond.isPending} onPress={() => respond.mutate({ requestId, accept: true }, { onError: failed })} />;
  return null;
}

/** Behind "more" on someone's profile: decline their request, block them or lift the block. */
export function BlockUserButton({ userId, username, isMine }: PublicProfileSectionProps) {
  const t = useT();
  const relationship = useRelationship(userId);
  const respond = useRespondToRequest();
  const block = useBlockUser();
  const unblock = useUnblockUser();
  if (isMine || !relationship.data) return null;
  const { relation, requestId } = relationship.data;
  if (relation === 'self' || relation === 'unavailable') return null;
  if (relation === 'blocked') return <Button label={t('common.shared.unblock')} icon="lock-open-outline" variant="secondary" fullWidth loading={unblock.isPending} onPress={() => unblock.mutate(userId, { onError: failed })} />;

  const confirm = () =>
    Alert.alert(t('friends.relationActions.block', { name: username }), t('friends.relationActions.theyAbleFindContactAny'), [
      { text: t('common.shared.cancel'), style: 'cancel' },
      { text: t('friends.relationActions.block2'), style: 'destructive', onPress: () => block.mutate(userId, { onError: failed }) },
    ]);
  return (
    <>
      {relation === 'incoming' && requestId ? <Button label={t('common.shared.decline')} variant="secondary" fullWidth loading={respond.isPending} onPress={() => respond.mutate({ requestId, accept: false }, { onError: failed })} /> : null}
      <Button label={t('friends.relationActions.block2')} icon="ban-outline" variant="secondary" fullWidth loading={block.isPending} onPress={confirm} />
    </>
  );
}
