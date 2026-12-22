import { View } from 'react-native';

import { useTheme } from '@/core/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type BadgeTone = 'primary' | 'neutral' | 'danger' | 'warning' | 'info' | 'live';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  icon?: IconName;
  /** Small filled dot before the label (used for "live"). */
  dot?: boolean;
}

/** A small pill, 11 px bold. `primary` is filled lime; the others are grey with a coloured label. */
export function Badge({ label, tone = 'neutral', icon, dot }: BadgeProps) {
  const { colors, radius } = useTheme();
  const palette = {
    primary: { fg: colors.onPrimary, bg: colors.primary },
    neutral: { fg: colors.text, bg: colors.surfaceSecondary },
    live: { fg: colors.success, bg: colors.surfaceSecondary },
    danger: { fg: colors.danger, bg: colors.surfaceSecondary },
    warning: { fg: colors.warning, bg: colors.surfaceSecondary },
    info: { fg: colors.info, bg: colors.surfaceSecondary },
  }[tone];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, minHeight: 26, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: palette.bg }}>
      {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: palette.fg }} /> : null}
      {icon ? <Icon name={icon} size={12} color={palette.fg} /> : null}
      <Text variant="captionStrong" style={{ color: palette.fg, fontSize: 11, lineHeight: 14 }}>
        {label}
      </Text>
    </View>
  );
}
