import { LinearGradient } from 'expo-linear-gradient';
import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme, withAlpha } from '@/core/theme';
import { GLYPHS } from '@/shared/components/glyphs';

import type { ChatLook } from '../domain/chatLook';
import { wallPath } from '../domain/wallpaper';

/** How far down the light of the ground reaches; below it the ground is its last colour (as `GlassBackdrop`). */
const REACH = 640;

/** The ground and the small drawings behind a chat, in the look the person chose for it. The drawings stay so faint that text over them is read as on the plain ground. */
export const ChatWall = memo(function ChatWall({ look, width, height, zoom = 1, faint = 0.06 }: { look: ChatLook; width: number; height: number; zoom?: number; faint?: number }) {
  const { colors } = useTheme();
  const ground = colors.chatGrounds[look.ground];
  const path = useMemo(() => wallPath(look.pattern, GLYPHS, width, height, zoom), [look.pattern, width, height, zoom]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: ground[2] }]}>
      <LinearGradient colors={[...ground]} locations={[0, 0.5, 1]} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: REACH * zoom }} />
      {path ? (
        <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }}>
          <Path d={path} fill="none" stroke={withAlpha(colors.text, faint)} strokeWidth={1.7 * zoom} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      ) : null}
    </View>
  );
});
