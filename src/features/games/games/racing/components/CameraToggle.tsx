import { Pressable, type StyleProp, type ViewStyle } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Icon } from '@/shared/components';

import { CAMERA_MODES, type CameraMode } from '../rendering/chaseCamera';

/** Round button of the race screens: the next camera (kept with the racing choices on this phone). */
export function CameraToggle({ mode, onChange, style }: { mode: CameraMode; onChange: (mode: CameraMode) => void; style: StyleProp<ViewStyle> }) {
  const t = useT();
  const { colors } = useTheme();
  const next = CAMERA_MODES[(CAMERA_MODES.indexOf(mode) + 1) % CAMERA_MODES.length]!;
  return (
    <Pressable style={style} onPress={() => onChange(next)} accessibilityRole="button" accessibilityLabel={t('games.racing.camera.next', { name: t(`games.racing.camera.${next}`) })}>
      <Icon name="videocam-outline" size={20} color={colors.onAccent} />
    </Pressable>
  );
}
