import Svg, { Circle, Path } from 'react-native-svg';
import { View } from 'react-native';

import { useTheme } from '@/core/theme';
import { Text } from '@/shared/components';

import { useChatBoard } from '../hooks/useChatGames';

/** A game pad that is also a cat: two ears on top, a mouth between the buttons. */
const PAD = 'M8 5.2c.2-1.5 1.5-2 2.6-1.1L14 7h4l3.4-2.9c1.1-.9 2.4-.4 2.6 1.1l.6 4c2.3 1.6 3.7 4.5 4.3 8.5.5 3.6.7 5.9-.3 7.5-1.4 2.2-4.4 2-6-.1l-2-2.7h-9.2l-2 2.7c-1.6 2.1-4.6 2.3-6 .1-1-1.6-.8-3.9-.3-7.5.6-4 2-6.9 4.3-8.5z';

export function PadPicture({ size }: { size: number }) {
  const { gamePad: c } = useTheme().colors;
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <Path d={PAD} translateY={1.8} fill={c.edge} />
      <Path d={PAD} fill={c.body} />
      <Path d="M10.8 11.8v5.4M8.1 14.5h5.4" stroke={c.ink} strokeWidth={2.6} strokeLinecap="round" />
      <Circle cx={19.9} cy={15.9} r={1.75} fill={c.buttons[0]} />
      <Circle cx={23.1} cy={13} r={1.75} fill={c.buttons[1]} />
      <Path d="M14.5 18.3l1.5 1.1 1.5-1.1" stroke={c.ink} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** The button beside the message box; a number says how many games of this chat wait for me. */
export function PadIcon({ conversationId, size }: { conversationId: string; size: number }) {
  const { colors } = useTheme();
  const waiting = useChatBoard(conversationId).data?.waiting.length ?? 0;
  return (
    <View>
      <PadPicture size={size} />
      {waiting > 0 ? (
        <View style={{ position: 'absolute', right: -10, top: -8, minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.background, backgroundColor: colors.badge }}>
          <Text variant="captionStrong" maxFontSizeMultiplier={1} style={{ color: colors.onAccent, fontSize: 10, lineHeight: 13, fontWeight: '800' }}>{waiting > 9 ? '9+' : waiting}</Text>
        </View>
      ) : null}
    </View>
  );
}
