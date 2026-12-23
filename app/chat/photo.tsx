import { useLocalSearchParams } from 'expo-router';

import { ChatPhotoScreen } from '@/features';

export default function ChatPhotoRoute() {
  const { bucket, path } = useLocalSearchParams<{ bucket?: string; path?: string }>();
  return <ChatPhotoScreen bucket={bucket ?? ''} path={path ?? ''} />;
}
