import { Pressable, type StyleProp, type ViewStyle } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Icon } from '@/shared/components';

/** Round speaker button of the race screens: turns the race sounds on or off (kept with the racing choices on this phone). */
export function SoundToggle({ on, onChange, style }: { on: boolean; onChange: (on: boolean) => void; style: StyleProp<ViewStyle> }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <Pressable style={style} onPress={() => onChange(!on)} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={t('games.racing.sound.label')}>
      <Icon name={on ? 'volume-high' : 'volume-mute'} size={20} color={colors.onAccent} />
    </Pressable>
  );
}
