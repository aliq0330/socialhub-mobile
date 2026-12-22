import { LinearGradient } from 'expo-linear-gradient';

import { useTheme } from '@/core/theme';

/** How far down the light of the ground reaches; below it the ground is the plain `background`. */
const REACH = 640;

/** The ground of a screen: violet light at the top that runs out into `background`. A game's look has a plain ground, nothing is drawn there. */
export function GlassBackdrop() {
  const { colors } = useTheme();
  if (colors.backdrop[0] === colors.background) return null;
  return <LinearGradient pointerEvents="none" colors={[...colors.backdrop]} locations={[0, 0.5, 1]} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: REACH }} />;
}
