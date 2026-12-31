import { createContext, useContext, useEffect, type ComponentType, type FunctionComponent, type ReactNode } from 'react';
import { I18nManager, Platform, StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { isRightToLeft, useLanguage } from '@/core/i18n';

export type Side = 'ltr' | 'rtl';
const SideContext = createContext<Side>('ltr');

/** The side the layout around this component starts on: `rtl` only on Arabic pages. */
export function useSide(): Side {
  return useContext(SideContext);
}

/** Where the words of an input field start. Phones know it from the layout; a browser puts an empty field's hint on the left. */
export function useInputSide(): TextStyle | null {
  const side = useSide();
  return Platform.OS === 'web' && side === 'rtl' ? { textAlign: 'right' } : null;
}

function Turned({ side, style, over = false, children }: { side: Side; style?: StyleProp<ViewStyle>; over?: boolean; children: ReactNode }) {
  // The web needs the attribute as well: React Native Web reads it for `marginStart` and the like.
  const web = Platform.OS === 'web' ? { dir: side } : null;
  return (
    <SideContext.Provider value={side}>
      <View {...web} pointerEvents={over ? 'box-none' : undefined} style={[{ direction: side }, over ? StyleSheet.absoluteFill : (style ?? { flex: 1 })]}>{children}</View>
    </SideContext.Provider>
  );
}

/**
 * Pages of a language written from right to left are mirrored by the layout itself (`direction`), not by the phone (`I18nManager.forceRTL` needs a
 * restart and would turn games round as well). Rows turn by themselves; use `marginStart`/`paddingEnd`, not left/right, between things in a row.
 */
export function ReadingRoot({ children }: { children: ReactNode }) {
  const side: Side = isRightToLeft(useLanguage()) ? 'rtl' : 'ltr';
  useEffect(() => {
    // The app turns its pages itself, whatever language the phone is in.
    if (Platform.OS !== 'web') I18nManager.allowRTL(false);
    else document.documentElement.dir = side;
  }, [side]);
  return <Turned side={side}>{children}</Turned>;
}

/** Boards, 3D scenes, thumb controls and maps stay as they are in every language: left is left. Text in them is still written in its own direction. `over`: a layer over what lies beside it, touches go through where it is empty. */
export function LeftToRight({ children, style, over }: { children: ReactNode; style?: StyleProp<ViewStyle>; over?: boolean }) {
  return useSide() === 'ltr' ? <>{children}</> : <Turned side="ltr" style={style} over={over}>{children}</Turned>;
}

/** A side on purpose, whatever is around it: the content of a row that is swiped, or a window of its own (a `Modal` does not take the layout's direction over). */
export function ReadingSide({ side, children, style }: { side?: Side; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const own: Side = isRightToLeft(useLanguage()) ? 'rtl' : 'ltr';
  return <Turned side={side ?? own} style={style}>{children}</Turned>;
}

/** A screen that stays left to right in every language, whoever opens it. */
export function leftToRight<P extends object>(Screen: ComponentType<P>): FunctionComponent<P> {
  const Straight = (props: P) => (
    <LeftToRight>
      <Screen {...props} />
    </LeftToRight>
  );
  Straight.displayName = 'LeftToRight';
  return Straight;
}
