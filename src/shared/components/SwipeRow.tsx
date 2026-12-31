import { useRef, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { LeftToRight, ReadingSide, useSide, useTheme } from '@/core/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface SwipeAction {
  key: string;
  icon: IconName;
  label: string;
  onPress(): void;
  /** The strong one of the pair (the app's colour); the other is quiet. */
  strong?: boolean;
}

const WIDTH = 84;
/** A press this soon after a pull belongs to the pull. */
const AFTER_PULL_MS = 400;
/** The row that is open now: only one at a time, whichever list it is in. */
let openRow: SwipeableMethods | null = null;

/** The buttons of one side. They come in with the row, so nothing shines through a row without a ground of its own. */
function Actions({ actions, side, moved, close }: { actions: readonly SwipeAction[]; side: 'left' | 'right'; moved: SharedValue<number>; close(): void }) {
  const { colors } = useTheme();
  const width = actions.length * WIDTH;
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: side === 'left' ? Math.min(0, moved.value - width) : Math.max(0, moved.value + width) }] }));
  return (
    <Animated.View aria-hidden style={[{ width, flexDirection: 'row' }, slide]}>
      {actions.map((a) => {
        const ink = a.strong ? colors.onPrimary : colors.text;
        return (
          <Pressable
            key={a.key}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            onPress={() => {
              close();
              a.onPress();
            }}
            style={({ pressed }) => ({ width: WIDTH, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4, backgroundColor: a.strong ? colors.primary : colors.surfaceRaised, opacity: pressed ? 0.7 : 1 })}
          >
            <Icon name={a.icon} size={22} color={ink} />
            <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: ink }}>{a.label}</Text>
          </Pressable>
        );
      })}
    </Animated.View>
  );
}

/**
 * A list row that is pulled aside for its quick actions: `left` shows when it is pulled to the right, `right` when it is pulled to the left.
 * `children` gets `tap`, which wraps what the row does when it is pressed: the end of a pull is not a press (a mouse on the web says it is).
 * It reaches over the screen's side padding (`inset`) to the edge. Whatever is here must also be in the row's long-press menu, because a
 * swipe cannot be found with a screen reader (the buttons are hidden from it). The list needs a `GestureHandlerRootView` around it.
 */
export function SwipeRow({ left, right, inset = 16, children }: { left: readonly SwipeAction[]; right: readonly SwipeAction[]; inset?: number; children(tap: (act: () => void) => () => void): ReactNode }) {
  const row = useRef<SwipeableMethods>(null);
  const close = () => row.current?.close();
  const side = useSide();
  const pulledAt = useRef(0);
  const pulled = () => {
    pulledAt.current = Date.now();
  };
  const tap = (act: () => void) => () => {
    if (Date.now() - pulledAt.current > AFTER_PULL_MS) act();
  };
  return (
    <LeftToRight style={{ marginHorizontal: 0 }}>
    <View style={{ marginHorizontal: -inset }}>
      <Swipeable
        ref={row}
        friction={1}
        overshootFriction={8}
        leftThreshold={WIDTH / 2}
        rightThreshold={WIDTH / 2}
        dragOffsetFromLeft={16}
        dragOffsetFromRight={-16}
        onSwipeableOpenStartDrag={pulled}
        onSwipeableCloseStartDrag={pulled}
        onSwipeableWillClose={pulled}
        onSwipeableWillOpen={() => {
          pulled();
          if (openRow !== row.current) openRow?.close();
          openRow = row.current;
        }}
        onSwipeableClose={() => {
          if (openRow === row.current) openRow = null;
        }}
        renderLeftActions={(_progress, moved) => <Actions actions={left} side="left" moved={moved} close={close} />}
        renderRightActions={(_progress, moved) => <Actions actions={right} side="right" moved={moved} close={close} />}
        childrenContainerStyle={{ paddingHorizontal: inset }}
      >
        <ReadingSide side={side} style={{}}>{children(tap)}</ReadingSide>
      </Swipeable>
    </View>
    </LeftToRight>
  );
}
