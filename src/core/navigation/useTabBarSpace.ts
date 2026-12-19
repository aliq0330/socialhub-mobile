import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { createContext, useContext } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useNativeUiActive } from './nativeUi';

/** `true` below the native tab bar only: the screens inside it have no JS bar to report a height, stack screens above it are not covered. */
export const NativeTabsScope = createContext(false);

/** Height of the (floating) iOS 26 / classic UITabBar plus a little air; deliberately generous: too much space is better than a hidden last row. */
const NATIVE_TAB_BAR_SPACE = 56;

/**
 * Space a tab screen must leave at its bottom so the last content is not covered by the tab bar.
 * Our own bar reports its height; the system's bar does not, so under the native look we use the home-indicator inset plus an estimate.
 * (Unverified on a device: docs/LIQUID-GLASS.md.)
 */
export function useTabBarSpace(): number {
  const jsHeight = useContext(BottomTabBarHeightContext) ?? 0;
  const insets = useSafeAreaInsets();
  const nativeActive = useNativeUiActive();
  const inNativeTabs = useContext(NativeTabsScope);
  const native = nativeActive && inNativeTabs;
  return native ? insets.bottom + NATIVE_TAB_BAR_SPACE : jsHeight;
}
