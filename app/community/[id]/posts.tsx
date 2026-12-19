import { useLocalSearchParams } from 'expo-router';

import { CommunityPostsScreen } from '@/features';

export default function CommunityPostsRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CommunityPostsScreen communityId={id ?? ''} />;
}
