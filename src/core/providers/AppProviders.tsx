import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ReadingRoot, ThemeProvider } from '@/core/theme';
import { queryClient } from '@/services/queryClient';

/**
 * The gesture root is the outermost view: on Android a `GestureDetector` (joystick, held button, card) without one above it never receives a touch,
 * while iOS and the web work without it, so the fault does not show there. A `Modal` is a window of its own and still needs its own root inside.
 */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <GestureHandlerRootView>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider><ReadingRoot>{children}</ReadingRoot></ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
