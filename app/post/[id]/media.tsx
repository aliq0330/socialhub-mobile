import { useLocalSearchParams } from 'expo-router';

import { PostMediaScreen } from '@/features';

export default function PostMediaRoute() {
  const { id, index } = useLocalSearchParams<{ id: string; index?: string }>();
  return <PostMediaScreen postId={id ?? ''} index={Number(index) || 0} />;
}
