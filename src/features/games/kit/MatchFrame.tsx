import { StatusBar } from 'expo-status-bar';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStyles, type Theme } from '@/core/theme';

import { usePicture } from './talk/desk';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  row: { flexDirection: 'row' as const },
  stage: { flex: 1, minHeight: 0, minWidth: 0, marginTop: 8 },
  people: { gap: 6, paddingBottom: 10 },
  right: { justifyContent: 'flex-end' as const, paddingLeft: 10 },
});

const between = (v: number, a: number, b: number) => Math.round(Math.min(b, Math.max(a, v)));

/**
 * A match whose picture lies below its bars (docs/GAME-KIT.md). Upright: bars, players, picture. On its side: bars and players in a column on the left, the picture as
 * high as the screen, and, when the game has one, its panel in a column on the right. The picture keeps its place in the tree, so turning never builds it again.
 */
export function MatchFrame({ wide, top, people, stage, children, right, foot, stageBottom = 0, sheet }: {
  wide: boolean; top: ReactNode; people: ReactNode; stage: ReactNode; /** What floats on the picture. */ children?: ReactNode;
  /** The game's panel: beside the picture; upright the game puts it into `foot`. */ right?: ReactNode; foot?: ReactNode; /** Room under the picture (upright). */ stageBottom?: number; sheet: ReactNode;
}) {
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const inner = width - insets.left - insets.right;
  const panel = wide && right;
  const column = insets.left + between(inner * 0.25, 168, 220);
  const [bars, setBars] = useState(0);
  usePicture(wide ? column : 0, wide ? Math.max(insets.top, 8) : bars);
  return (
    <View style={[styles.root, wide ? styles.row : null]}>
      {wide ? (
        <View style={{ width: column, paddingLeft: insets.left }}>
          {top}
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.people, { paddingBottom: Math.max(insets.bottom, 10) }]}>{people}</ScrollView>
        </View>
      ) : <View onLayout={(e) => setBars(Math.round(e.nativeEvent.layout.height))}>{top}{people}</View>}
      <View style={[styles.stage, wide ? { marginTop: 0 } : { marginBottom: stageBottom }]}>
        {stage}
        <View style={[StyleSheet.absoluteFill, wide ? { right: panel ? 0 : insets.right, bottom: insets.bottom } : null]} pointerEvents="box-none">{children}</View>
      </View>
      {panel ? <View style={[styles.right, { width: insets.right + between(inner * 0.28, 196, 260), paddingRight: insets.right + 10, paddingBottom: Math.max(insets.bottom, 10) }]}>{right}</View> : null}
      {wide ? <StatusBar hidden /> : foot}
      {sheet}
    </View>
  );
}
