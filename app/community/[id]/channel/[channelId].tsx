import { useLocalSearchParams } from 'expo-router';

import { ChannelScreen } from '@/features';

export default function CommunityChannelRoute() {
  const { id, channelId } = useLocalSearchParams<{ id: string; channelId: string }>();
  return <ChannelScreen communityId={id ?? ''} channelId={channelId ?? ''} />;
}
