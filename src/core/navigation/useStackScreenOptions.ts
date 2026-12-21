import type { NativeStackNavigationOptions } from 'expo-router';
import { createElement } from 'react';

import { useTheme } from '@/core/theme';
import { StackHeader } from '@/shared/components/StackHeader';

/** Theme-aware default options for every pushed (non-tab) screen: the app's own header, not the system's. */
export function useStackScreenOptions(): NativeStackNavigationOptions {
  const { colors } = useTheme();
  return {
    header: (props) => createElement(StackHeader, props),
    contentStyle: { backgroundColor: colors.background },
  };
}
