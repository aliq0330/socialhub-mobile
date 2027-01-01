import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { useTDynamic } from '@/core/i18n';
import { StickerView, stickerForEmoji } from '@/features/chat/public';
import { Text } from '@/shared/components';

import { SIGN } from './art.ts';

const STICKER = 74;

/** What somebody has just said at the table, beside them: a bubble, or Catpa's sticker when the line is one. */
export function Said({ text, at }: { text: string; at: ViewStyle }) {
  const td = useTDynamic();
  const sticker = stickerForEmoji(text);
  return (
    <View pointerEvents="none" style={[styles.place, at]} accessibilityLiveRegion="polite">
      <Animated.View key={text} entering={ZoomIn.duration(180)}>
        {sticker ? <StickerView id={sticker} size={STICKER} label={td(`messages.stickers.${sticker}`, text)} /> : <View style={styles.bubble}><Text variant="caption" numberOfLines={2} style={styles.text}>{text}</Text></View>}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', zIndex: 20 },
  bubble: { maxWidth: 160, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 11, backgroundColor: SIGN.bubble },
  text: { color: SIGN.bubbleText, fontWeight: '700' },
});
