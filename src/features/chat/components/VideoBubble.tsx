import { useVideoPlayer, VideoView } from 'expo-video';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Icon } from '@/shared/components';

/**
 * Inline video with native controls, from a signed URL. It starts as a tile: the player, and the download, begin when it is pressed, so
 * opening a chat with ten videos downloads none. Not verified on a device yet.
 */
export function VideoBubble({ url, width, height }: { url: string; width: number | null; height: number | null }) {
  const t = useT();
  const { colors } = useTheme();
  // The address that was pressed: a renewed one must not start the video again.
  const [playing, setPlaying] = useState<string | null>(null);
  const ratio = width && height ? width / height : 16 / 9;
  return (
    <View style={{ width: 240, aspectRatio: Math.min(Math.max(ratio, 0.6), 1.9), borderRadius: 12, overflow: 'hidden' }}>
      {playing ? (
        <ActiveVideo url={playing} />
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={t('posts.card.playVideo')} onPress={() => setPlaying(url)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.stage[0] }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.hud }}>
            <Icon name="play" size={24} color={colors.onHud} filled />
          </View>
        </Pressable>
      )}
    </View>
  );
}

function ActiveVideo({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
    p.play();
  });
  return <VideoView player={player} style={{ width: '100%', height: '100%' }} nativeControls contentFit="contain" />;
}
