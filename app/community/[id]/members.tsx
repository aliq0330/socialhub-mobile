import { useLocalSearchParams } from 'expo-router';

import { CommunityMembersScreen } from '@/features';

export default function CommunityMembersRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CommunityMembersScreen communityId={id ?? ''} />;
}
