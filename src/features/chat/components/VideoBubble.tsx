import { useVideoPlayer, VideoView } from 'expo-video';
import { View } from 'react-native';

/** Inline video with native controls, from a signed URL. Not verified on a device yet. */
export function VideoBubble({ url, width, height }: { url: string; width: number | null; height: number | null }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
  });
  const ratio = width && height ? width / height : 16 / 9;
  return (
    <View style={{ width: 240, aspectRatio: Math.min(Math.max(ratio, 0.6), 1.9), borderRadius: 12, overflow: 'hidden' }}>
      <VideoView player={player} style={{ width: '100%', height: '100%' }} nativeControls contentFit="contain" />
    </View>
  );
}
