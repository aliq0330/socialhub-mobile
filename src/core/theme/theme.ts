import { darkColors, lightColors, type ColorPalette } from './colors';
import { layout, radius, spacing, typography } from './tokens';

export type ThemeName = 'dark' | 'light';

export interface Theme {
  name: ThemeName;
  isDark: boolean;
  colors: ColorPalette;
  spacing: typeof spacing;
  radius: typeof radius;
  typography: typeof typography;
  layout: typeof layout;
}

function createTheme(name: ThemeName, colors: ColorPalette): Theme {
  return { name, isDark: name === 'dark', colors, spacing, radius, typography, layout };
}

export const darkTheme = createTheme('dark', darkColors);
export const lightTheme = createTheme('light', lightColors);

export const themes: Record<ThemeName, Theme> = { dark: darkTheme, light: lightTheme };
