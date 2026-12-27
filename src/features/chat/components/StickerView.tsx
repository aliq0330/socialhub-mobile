import { useEffect } from 'react';
import { Image, View, type ImageSourcePropType } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { STICKER_COLUMNS, STICKER_FRAMES, STICKER_LOOP_MS, type StickerId } from '../domain/stickers';

/** Sheets of 4 x 4 pictures of one loop, made by `tools/mascot/build.py`: 288 px pictures for messages, 176 px for the rest. */
const SHEETS: Record<StickerId, { large: ImageSourcePropType; small: ImageSourcePropType }> = {
  love: { large: require('../../../../assets/art/stickers/love.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/love-s.webp') as ImageSourcePropType },
  laugh: { large: require('../../../../assets/art/stickers/laugh.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/laugh-s.webp') as ImageSourcePropType },
  like: { large: require('../../../../assets/art/stickers/like.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/like-s.webp') as ImageSourcePropType },
  fire: { large: require('../../../../assets/art/stickers/fire.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/fire-s.webp') as ImageSourcePropType },
  clap: { large: require('../../../../assets/art/stickers/clap.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/clap-s.webp') as ImageSourcePropType },
  shock: { large: require('../../../../assets/art/stickers/shock.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/shock-s.webp') as ImageSourcePropType },
  cry: { large: require('../../../../assets/art/stickers/cry.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/cry-s.webp') as ImageSourcePropType },
  angry: { large: require('../../../../assets/art/stickers/angry.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/angry-s.webp') as ImageSourcePropType },
  win: { large: require('../../../../assets/art/stickers/win.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/win-s.webp') as ImageSourcePropType },
  kiss: { large: require('../../../../assets/art/stickers/kiss.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/kiss-s.webp') as ImageSourcePropType },
  hello: { large: require('../../../../assets/art/stickers/hello.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/hello-s.webp') as ImageSourcePropType },
  dance: { large: require('../../../../assets/art/stickers/dance.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/dance-s.webp') as ImageSourcePropType },
  gift: { large: require('../../../../assets/art/stickers/gift.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/gift-s.webp') as ImageSourcePropType },
  sleep: { large: require('../../../../assets/art/stickers/sleep.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/sleep-s.webp') as ImageSourcePropType },
  play: { large: require('../../../../assets/art/stickers/play.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/play-s.webp') as ImageSourcePropType },
  thanks: { large: require('../../../../assets/art/stickers/thanks.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/thanks-s.webp') as ImageSourcePropType },
  shy: { large: require('../../../../assets/art/stickers/shy.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/shy-s.webp') as ImageSourcePropType },
  think: { large: require('../../../../assets/art/stickers/think.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/think-s.webp') as ImageSourcePropType },
  cool: { large: require('../../../../assets/art/stickers/cool.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/cool-s.webp') as ImageSourcePropType },
  bored: { large: require('../../../../assets/art/stickers/bored.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/bored-s.webp') as ImageSourcePropType },
  please: { large: require('../../../../assets/art/stickers/please.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/please-s.webp') as ImageSourcePropType },
  morning: { large: require('../../../../assets/art/stickers/morning.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/morning-s.webp') as ImageSourcePropType },
  birthday: { large: require('../../../../assets/art/stickers/birthday.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/birthday-s.webp') as ImageSourcePropType },
  dunno: { large: require('../../../../assets/art/stickers/dunno.webp') as ImageSourcePropType, small: require('../../../../assets/art/stickers/dunno-s.webp') as ImageSourcePropType },
};

/** The picture shown when nothing moves: arms, drops and hearts are out in all of them. */
const STILL = 3;

interface StickerViewProps {
  id: StickerId;
  size: number;
  /** How many rounds it moves: endless by default, 0 = a still picture. */
  loops?: number;
  /** Moves again each time this changes (only with a number of `loops`). */
  run?: number;
  label?: string;
}

/** One of Catpa's stickers, moving. With "reduce motion" on it is a still picture. */
export function StickerView({ id, size, loops = -1, run = 0, label }: StickerViewProps) {
  const reduce = useReducedMotion();
  const frame = useSharedValue(STILL);
  const still = reduce || loops === 0;

  useEffect(() => {
    if (still) {
      frame.value = STILL;
      return undefined;
    }
    frame.value = 0;
    frame.value = withRepeat(withTiming(STICKER_FRAMES, { duration: STICKER_LOOP_MS, easing: Easing.linear }), loops, false, (finished) => {
      if (finished) frame.value = STILL;
    });
    return () => cancelAnimation(frame);
  }, [frame, still, loops, run]);

  const s = Math.round(size);
  const style = useAnimatedStyle(() => {
    const i = Math.floor(frame.value) % STICKER_FRAMES;
    return { transform: [{ translateX: -(i % STICKER_COLUMNS) * s }, { translateY: -Math.floor(i / STICKER_COLUMNS) * s }] };
  });
  const sheet = SHEETS[id];
  const whole = { width: s * STICKER_COLUMNS, height: s * (STICKER_FRAMES / STICKER_COLUMNS) };
  return (
    <View accessible={label !== undefined} accessibilityRole={label !== undefined ? 'image' : undefined} accessibilityLabel={label} style={{ width: s, height: s, overflow: 'hidden' }}>
      <Animated.View style={[whole, style]}>
        <Image source={s > 90 ? sheet.large : sheet.small} fadeDuration={0} accessibilityIgnoresInvertColors style={whole} />
      </Animated.View>
    </View>
  );
}
