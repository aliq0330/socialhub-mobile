import { useCurrentUserId } from '@/features/account/public';
import { ErrorState, LoadingState, Screen } from '@/shared/components';

import { useConversationDetail } from '../hooks/chatQueries';
import { DirectInfoScreen } from './DirectInfoScreen';
import { GroupInfoScreen } from './GroupInfoScreen';

/** `/chat/info/[id]`: the page behind the name at the top of a chat, for two people or for a group. */
export function ChatInfoScreen({ conversationId }: { conversationId: string }) {
  const me = useCurrentUserId();
  const detail = useConversationDetail(conversationId);
  if (detail.isPending) return <Screen><LoadingState layout="list" count={4} /></Screen>;
  if (detail.isError || !detail.data) return <Screen><ErrorState message={detail.error?.message} onRetry={() => void detail.refetch()} /></Screen>;
  const other = detail.data.type === 'direct' ? detail.data.members.find((m) => m.userId !== me) : undefined;
  return other ? <DirectInfoScreen detail={detail.data} other={other} /> : <GroupInfoScreen conversationId={conversationId} />;
}
