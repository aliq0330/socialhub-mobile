import { Stack } from 'expo-router';
import { useMemo } from 'react';

import { ThemeContext, useTheme } from '@/core/theme';
import { StackHeader } from '@/shared/components/StackHeader';

/** Draws the header of a screen in the colours the screen is in: a game look, the ground of a chat (the stack above it only knows the app theme). */
export function GameLookHeader() {
  const theme = useTheme();
  const options = useMemo(
    () => ({
      header: (props: Parameters<typeof StackHeader>[0]) => (
        <ThemeContext.Provider value={theme}>
          <StackHeader {...props} />
        </ThemeContext.Provider>
      ),
      contentStyle: { backgroundColor: theme.colors.background },
    }),
    [theme],
  );
  return <Stack.Screen options={options} />;
}
