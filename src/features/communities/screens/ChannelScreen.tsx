import { Stack } from 'expo-router';
import { useMemo } from 'react';

import { useT, useTDynamic } from '@/core/i18n';
import { ChatRoomView, type ConversationMember } from '@/features/chat/public';
import { EmptyState, ErrorState, LoadingState, Notice, Screen } from '@/shared/components';

import { useCommunity, useCommunityChannels, useCommunityMembers } from '../hooks/communityQueries';

/** A community channel: the shared message view on the channel's conversation, plus a note for channels without chat. */
export function ChannelScreen({ communityId, channelId }: { communityId: string; channelId: string }) {
  const t = useT();
  const td = useTDynamic();
  const community = useCommunity(communityId);
  const channels = useCommunityChannels(communityId, true);
  const members = useCommunityMembers(communityId);

  const names: ConversationMember[] = useMemo(
    () => (members.data ?? []).map((m) => ({ userId: m.userId, role: m.role, username: m.username, displayName: m.displayName, avatarUrl: m.avatarUrl, mutedUntil: m.mutedUntil })),
    [members.data],
  );

  if (community.isPending || channels.isPending) return <LoadingState layout="list" count={5} />;
  const channel = channels.data?.find((c) => c.id === channelId);
  if (community.isError || channels.isError || !community.data || !channel) {
    return <ErrorState message={channels.error?.message ?? community.error?.message ?? t('communities.detail.notFound')} onRetry={() => { void channels.refetch(); void community.refetch(); }} />;
  }

  if (channel.type === 'voice') {
    return (
      <>
        <Stack.Screen options={{ title: `# ${channel.name}` }} />
        <Screen>
          <EmptyState icon="mic-outline" title={td(`communities.channelTypes.${channel.type}`, channel.type)} description={t('communities.channelTypes.voiceNote')} />
        </Screen>
      </>
    );
  }

  const readOnly = channel.canPost ? null : channel.type === 'announcement' ? t('communities.channelTypes.announcementOnly') : t('communities.channelTypes.noPost');
  return (
    <>
      <Stack.Screen options={{ title: `# ${channel.name}` }} />
      <ChatRoomView
        conversationId={channel.conversationId}
        scope="community"
        myRole={community.data.myRole}
        isGroup
        members={names}
        readOnlyReason={readOnly}
        canReact={channel.reactionsEnabled}
      />
      {members.isError ? <Notice tone="warning" message={members.error.message} /> : null}
    </>
  );
}
