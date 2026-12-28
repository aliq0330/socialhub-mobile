import { createContext, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Dimensions, Keyboard, LayoutAnimation, Platform, View, type KeyboardEvent, type StyleProp, type ViewStyle } from 'react-native';

import { keyboardOverlap } from '../utils/overlayLayout';

const KeyboardOpenContext = createContext(false);

/** Whether the keyboard covers the bottom of the surrounding `KeyboardScreen` (then the home-bar inset is not needed). */
export function useKeyboardOpen(): boolean {
  return useContext(KeyboardOpenContext);
}

/**
 * The root of a screen with a text box at its bottom: it ends exactly at the top of the keyboard.
 * React Native's `KeyboardAvoidingView` needs the height of the header as a number and leaves a gap (or hides the box) when the guess
 * is wrong; this measures where the view really ends in the window.
 */
export function KeyboardScreen({ children, style, pointerEvents }: { children: ReactNode; style?: StyleProp<ViewStyle>; /** `box-none` when it lies over something that must still be touched. */ pointerEvents?: 'box-none' }) {
  const root = useRef<ComponentRef<typeof View>>(null);
  const [space, setSpace] = useState(0);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const ios = Platform.OS === 'ios';
    let shown = false;
    const move = (next: number, event: KeyboardEvent | undefined) => {
      if (ios && event && event.duration > 10) {
        LayoutAnimation.configureNext({ duration: event.duration, update: { duration: event.duration, type: LayoutAnimation.Types.keyboard } });
      }
      setSpace(next);
    };
    const show = (event: KeyboardEvent) => {
      shown = true;
      root.current?.measureInWindow((_x, y, _width, height) => {
        // The answer may come after the keyboard went away again.
        if (shown) move(keyboardOverlap(y + height, { top: event.endCoordinates.screenY, height: event.endCoordinates.height }, Dimensions.get('window').height), event);
      });
    };
    const hide = (event: KeyboardEvent) => {
      shown = false;
      move(0, event);
    };
    const subscriptions = [Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', show), Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', hide)];
    return () => {
      for (const s of subscriptions) s.remove();
    };
  }, []);

  return (
    <View ref={root} collapsable={false} pointerEvents={pointerEvents} style={[{ flex: 1 }, style, { paddingBottom: space }]}>
      <KeyboardOpenContext.Provider value={space > 0}>{children}</KeyboardOpenContext.Provider>
    </View>
  );
}
