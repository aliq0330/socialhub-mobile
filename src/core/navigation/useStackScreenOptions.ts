import type { NativeStackNavigationOptions } from 'expo-router';

import { useTheme } from '@/core/theme';

/** Theme-aware default options for every pushed (non-tab) screen. */
export function useStackScreenOptions(): NativeStackNavigationOptions {
  const { colors } = useTheme();
  return {
    headerStyle: { backgroundColor: colors.background },
    headerTintColor: colors.text,
    headerTitleStyle: { color: colors.text, fontWeight: '600', fontSize: 17 },
    headerShadowVisible: false,
    headerBackButtonDisplayMode: 'minimal',
    contentStyle: { backgroundColor: colors.background },
  };
}
