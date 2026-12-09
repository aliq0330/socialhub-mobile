import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { Icon, Text } from '@/shared/components';
import { useTheme } from '@/core/theme';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** Plays one voice message from a signed URL. Not verified on a device yet. */
export function AudioBubble({ url, durationMs }: { url: string; durationMs: number | null }) {
  const t = useT();
  const { colors } = useTheme();
  const player = useAudioPlayer(url);
  const status = useAudioPlayerStatus(player);
  const total = status.duration > 0 ? status.duration : (durationMs ?? 0) / 1000;
  const toggle = () => {
    if (status.playing) player.pause();
    else {
      if (status.didJustFinish || (total > 0 && status.currentTime >= total - 0.1)) void player.seekTo(0);
      player.play();
    }
  };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={status.playing ? t('messages.attach.pause') : t('messages.attach.play')} onPress={toggle} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 160, minHeight: 40 }}>
      <Icon name={status.playing ? 'pause-circle' : 'play-circle'} size={34} color={colors.primary} />
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' }}>
          <View style={{ width: `${total > 0 ? Math.min(100, (status.currentTime / total) * 100) : 0}%`, height: 4, backgroundColor: colors.primary }} />
        </View>
        <Text variant="caption" tone="secondary">{clock(status.playing || status.currentTime > 0 ? status.currentTime : total)}</Text>
      </View>
    </Pressable>
  );
}
