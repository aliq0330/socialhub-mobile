import { useT } from '@/core/i18n';
import { Badge, Button } from '@/shared/components';

import { useSendFriendRequest } from '../hooks/friendQueries';
import type { SearchResult } from '../types';

/** What a search result offers: "Add", or what already is between us. */
export function AddFriendAction({ result }: { result: SearchResult }) {
  const t = useT();
  const send = useSendFriendRequest();
  if (result.relation === 'friends' || send.data === 'accepted') return <Badge label={t('common.shared.friends')} tone="primary" />;
  if (result.relation === 'outgoing' || send.data === 'pending') return <Badge label={t('friends.resultAction.requested')} />;
  if (result.relation === 'incoming') return <Badge label={t('friends.resultAction.wantsAdd')} tone="warning" />;
  return <Button label={t('friends.resultAction.add')} compact loading={send.isPending} onPress={() => send.mutate(result.userId)} />;
}
