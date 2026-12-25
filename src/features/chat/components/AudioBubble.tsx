import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { Icon, Text } from '@/shared/components';
import { useTheme, withAlpha } from '@/core/theme';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** Plays one voice message from a signed URL; it is downloaded when play is pressed, not when the chat is opened. Not verified on a device yet. */
export function AudioBubble({ url, durationMs, mine }: { url: string; durationMs: number | null; /** On my lime bubble the controls are dark. */ mine: boolean }) {
  const t = useT();
  const { colors } = useTheme();
  const ink = mine ? colors.onPrimary : colors.primaryInk;
  const [source, setSource] = useState<string | null>(null);
  const player = useAudioPlayer(source);
  useEffect(() => {
    if (source) player.play();
  }, [source, player]);
  const status = useAudioPlayerStatus(player);
  const total = status.duration > 0 ? status.duration : (durationMs ?? 0) / 1000;
  const toggle = () => {
    if (!source) setSource(url);
    else if (status.playing) player.pause();
    else {
      if (status.didJustFinish || (total > 0 && status.currentTime >= total - 0.1)) void player.seekTo(0);
      player.play();
    }
  };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={status.playing ? t('messages.attach.pause') : t('messages.attach.play')} onPress={toggle} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 160, minHeight: 40 }}>
      <Icon name={status.playing ? 'pause-circle' : 'play-circle'} size={34} color={ink} />
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: withAlpha(ink, 0.25), overflow: 'hidden' }}>
          <View style={{ width: `${total > 0 ? Math.min(100, (status.currentTime / total) * 100) : 0}%`, height: 4, backgroundColor: ink }} />
        </View>
        <Text variant="caption" tone={mine ? 'onPrimary' : 'secondary'}>{clock(status.playing || status.currentTime > 0 ? status.currentTime : total)}</Text>
      </View>
    </Pressable>
  );
}
