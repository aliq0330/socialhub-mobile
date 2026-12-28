import { useCallback, useState } from 'react';
import { useWindowDimensions, type LayoutChangeEvent } from 'react-native';

/**
 * The real size of a full-screen 3D view: put `onLayout` on its root. The window size alone is not enough: on some Android phones it leaves out
 * the status bar and the navigation buttons although the app draws under both, and the picture ends above an empty strip (Xiaomi Mi 13).
 * The window size stands in until the first layout.
 */
export function useScreenArea() {
  const screen = useWindowDimensions();
  const [space, setSpace] = useState<{ width: number; height: number } | null>(null);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) setSpace((s) => (s?.width === width && s.height === height ? s : { width, height }));
  }, []);
  const { width, height } = space ?? screen;
  return { width, height, onLayout };
}
