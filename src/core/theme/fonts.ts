import { useFonts } from 'expo-font';

import { FONT_BOLD, FONT_EXTRABOLD, FONT_REGULAR, FONT_SEMIBOLD } from './fontFamily';

/** The app's typeface (Sora, SIL Open Font License, `@expo-google-fonts/sora`). */
const FILES = {
  [FONT_REGULAR]: require('@expo-google-fonts/sora/400Regular/Sora_400Regular.ttf'),
  [FONT_SEMIBOLD]: require('@expo-google-fonts/sora/600SemiBold/Sora_600SemiBold.ttf'),
  [FONT_BOLD]: require('@expo-google-fonts/sora/700Bold/Sora_700Bold.ttf'),
  [FONT_EXTRABOLD]: require('@expo-google-fonts/sora/800ExtraBold/Sora_800ExtraBold.ttf'),
};

/** True once the fonts are in, or could not be loaded (the system font is then used: a font never blocks the app). */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts(FILES);
  return loaded || !!error;
}
