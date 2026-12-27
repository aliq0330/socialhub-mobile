import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { Icon, Text } from '@/shared/components';
import { useTheme, withAlpha } from '@/core/theme';

import { clock } from '../domain/files';
import { useVoicePlayer } from '../hooks/useVoicePlayer';

/** Plays one voice message where it stands in the chat. A long press on it opens the menu of the message. */
export function AudioBubble({ url, durationMs, mine, onLongPress }: { url: string; durationMs: number | null; /** On my lime bubble the controls are dark. */ mine: boolean; onLongPress?(): void }) {
  const t = useT();
  const { colors } = useTheme();
  const ink = mine ? colors.onPrimary : colors.primaryInk;
  const sound = useVoicePlayer(url, durationMs);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={sound.playing ? t('messages.attach.pause') : t('messages.attach.play')} onPress={sound.toggle} onLongPress={onLongPress} delayLongPress={180} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 160, minHeight: 40 }}>
      <Icon name={sound.playing ? 'pause-circle' : 'play-circle'} size={34} color={ink} />
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: withAlpha(ink, 0.25), overflow: 'hidden' }}>
          <View style={{ width: `${sound.total > 0 ? Math.min(100, (sound.at / sound.total) * 100) : 0}%`, height: 4, backgroundColor: ink }} />
        </View>
        <Text variant="caption" tone={mine ? 'onPrimary' : 'secondary'}>{clock(sound.playing || sound.at > 0 ? sound.at : sound.total)}</Text>
      </View>
    </Pressable>
  );
}
