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

/** 22 high pill, 11px/650. neutral = well, primary = brass-soft, live = sage-soft. */
export function Badge({ label, tone = 'neutral', icon, dot }: BadgeProps) {
  const { colors } = useTheme();
  const palette = {
    primary: { fg: colors.primaryInk, bg: colors.primarySoft },
    neutral: { fg: colors.textSecondary, bg: colors.surfaceSecondary },
    live: { fg: colors.success, bg: colors.successSoft },
    danger: { fg: colors.danger, bg: colors.surfaceSecondary },
    warning: { fg: colors.warning, bg: colors.surfaceSecondary },
    info: { fg: colors.info, bg: colors.infoSoft },
  }[tone];
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: 5,
        height: 22,
        paddingHorizontal: 8,
        borderRadius: 999,
        backgroundColor: palette.bg,
      }}
    >
      {dot ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: palette.fg }} /> : null}
      {icon ? <Icon name={icon} size={12} color={palette.fg} /> : null}
      <Text variant="captionStrong" style={{ color: palette.fg, fontSize: 11, lineHeight: 14, fontWeight: '700', letterSpacing: 0.2 }}>
        {label}
      </Text>
    </View>
  );
}
