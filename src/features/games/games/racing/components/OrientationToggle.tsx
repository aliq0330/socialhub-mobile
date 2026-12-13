import { Pressable, type StyleProp, type ViewStyle } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Icon } from '@/shared/components';

/** Round button of the race screens: landscape or portrait while racing (kept with the racing choices on this phone). */
export function OrientationToggle({ landscape, onChange, style }: { landscape: boolean; onChange: (landscape: boolean) => void; style: StyleProp<ViewStyle> }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <Pressable
      style={style}
      onPress={() => onChange(!landscape)}
      accessibilityRole="button"
      accessibilityLabel={landscape ? t('games.racing.orientation.toPortrait') : t('games.racing.orientation.toLandscape')}
    >
      <Icon name={landscape ? 'phone-portrait-outline' : 'phone-landscape-outline'} size={20} color={colors.onAccent} />
    </Pressable>
  );
}
