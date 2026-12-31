import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

import { useLanguage } from '@/core/i18n';
import { useSettingsStore } from '@/store/settingsStore';

import { FONT_REGULAR } from './fontFamily';
import { fontHasLanguage } from './fontLanguages';
import { GlassProvider } from './GlassProvider';
import { themes, type Theme } from './theme';

/** Exported for `GameLookProvider` and `ChatGroundProvider` only: screens read the theme with `useTheme` / `useStyles`. */
export const ThemeContext = createContext<Theme>(themes.dark);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const preference = useSettingsStore((s) => s.themePreference);
  const systemScheme = useColorScheme();

  // Styles are kept per theme object and hold a typeface: a language with other letters needs its own.
  const own = !fontHasLanguage(FONT_REGULAR, useLanguage());
  const theme = useMemo<Theme>(() => {
    const picked = preference === 'system' ? (systemScheme === 'light' ? themes.light : themes.dark) : themes[preference];
    return own ? { ...picked } : picked;
  }, [preference, systemScheme, own]);

  return (
    <ThemeContext.Provider value={theme}>
      <GlassProvider>{children}</GlassProvider>
    </ThemeContext.Provider>
  );
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/**
 * Creates theme-aware styles. Pass a module-level factory so the reference is stable:
 *
 *   const createStyles = (t: Theme) => ({ card: { backgroundColor: t.colors.surface } });
 *   const styles = useStyles(createStyles);
 */
type StyleMap = Record<string, ViewStyle | TextStyle | ImageStyle>;

export function useStyles<T extends StyleMap>(factory: (theme: Theme) => T): T {
  const theme = useTheme();
  return useMemo(() => StyleSheet.create(factory(theme)), [factory, theme]);
}
