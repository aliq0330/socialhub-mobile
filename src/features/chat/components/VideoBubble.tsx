import { View } from 'react-native';

import { useTheme } from '@/core/theme';
import { Icon } from '@/shared/components';

/** The tile of a video in the chat. Nothing is downloaded for it; the message opens the video over the whole screen when it is tapped. */
export function VideoBubble({ width, height }: { width: number | null; height: number | null }) {
  const { colors } = useTheme();
  const ratio = width && height ? width / height : 16 / 9;
  return (
    <View style={{ width: 240, aspectRatio: Math.min(Math.max(ratio, 0.6), 1.9), borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.stage[0] }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.hud }}>
        <Icon name="play" size={24} color={colors.onHud} filled />
      </View>
    </View>
  );
}
