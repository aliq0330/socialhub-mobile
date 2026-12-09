import { View } from 'react-native';

import { useTheme } from '@/core/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type BadgeTone = 'primary' | 'neutral' | 'danger' | 'warning' | 'info';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  icon?: IconName;
}

export function Badge({ label, tone = 'neutral', icon }: BadgeProps) {
  const { colors, spacing, radius } = useTheme();
  const palette = {
    primary: { fg: colors.primary, bg: colors.primarySoft },
    neutral: { fg: colors.textSecondary, bg: colors.surfaceSecondary },
    danger: { fg: colors.danger, bg: colors.surfaceSecondary },
    warning: { fg: colors.warning, bg: colors.surfaceSecondary },
    info: { fg: colors.info, bg: colors.surfaceSecondary },
  }[tone];
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: spacing.xs,
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.xxs + 1,
        borderRadius: radius.pill,
        backgroundColor: palette.bg,
      }}
    >
      {icon ? <Icon name={icon} size={12} color={palette.fg} /> : null}
      <Text variant="captionStrong" style={{ color: palette.fg, fontSize: 12, lineHeight: 16 }}>
        {label}
      </Text>
    </View>
  );
}
