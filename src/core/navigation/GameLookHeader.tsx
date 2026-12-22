import { Stack } from 'expo-router';

import { useTheme } from '@/core/theme';

import { useStackScreenOptions } from './useStackScreenOptions';

/** Gives the native header of a screen the colours and typeface of the game look it is in (the stack itself only knows the app theme). */
export function GameLookHeader() {
  const { typography } = useTheme();
  const options = useStackScreenOptions();
  const fontFamily = typography.subheading.fontFamily;
  return <Stack.Screen options={{ ...options, headerTitleStyle: { ...options.headerTitleStyle, ...(fontFamily ? { fontFamily, fontWeight: '400' } : null) } }} />;
}
