import { useLocalSearchParams } from 'expo-router';

import { CommunityManageScreen } from '@/features';

export default function CommunityManageRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CommunityManageScreen communityId={id ?? ''} />;
}
