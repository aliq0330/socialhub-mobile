import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Text } from '@/shared/components';

/** Pictures a second of a game that is drawn with views: counted from the screen's own beat, so a busy game shows a lower number. A 3D game counts its own (`Stage3D`). */
export function FpsMeter() {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [fps, setFps] = useState<number | null>(null);
  useEffect(() => {
    let [id, since, frames] = [0, 0, 0];
    const beat = (now: number) => {
      if (since === 0) since = now; else frames += 1;
      if (now - since >= 1000) { setFps(Math.round((frames * 1000) / (now - since))); since = now; frames = 0; }
      id = requestAnimationFrame(beat);
    };
    id = requestAnimationFrame(beat);
    return () => cancelAnimationFrame(id);
  }, []);
  if (fps === null) return null;
  return <View pointerEvents="none" style={{ position: 'absolute', left: Math.max(insets.left, 8), bottom: Math.max(insets.bottom, 8), borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: colors.hud }}><Text variant="caption" style={{ color: colors.onHud }}>{t('arcade.kit.fpsOnly', { fps })}</Text></View>;
}
