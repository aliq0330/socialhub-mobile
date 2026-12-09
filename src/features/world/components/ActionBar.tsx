import { Pressable, View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, gap: t.spacing.sm, justifyContent: 'center' as const, flexWrap: 'wrap' as const },
  btn: {
    minWidth: 56,
    minHeight: 56,
    borderRadius: 28,
    backgroundColor: t.colors.overlay,
    borderWidth: 2,
    borderColor: t.colors.border,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    paddingHorizontal: t.spacing.sm,
  },
  on: { borderColor: t.colors.primary, backgroundColor: t.colors.primarySoft },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.75 },
});

export interface ActionDef {
  id: string;
  label: string;
  icon: IconName;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
  badge?: string;
}

/** Row of round action buttons (run, sit/stand, interact, emotes, chat, players). */
export function ActionBar({ actions }: { actions: readonly ActionDef[] }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      {actions.map((a) => (
        <Pressable
          key={a.id}
          onPress={a.onPress}
          disabled={a.disabled}
          accessibilityRole="button"
          accessibilityLabel={a.label}
          accessibilityState={{ selected: a.active, disabled: a.disabled }}
          style={({ pressed }) => [styles.btn, a.active && styles.on, a.disabled && styles.disabled, pressed && styles.pressed]}
        >
          <Icon name={a.icon} size={22} color={a.active ? colors.primary : colors.text} />
          {a.badge ? (
            <Text variant="caption" tone="muted">
              {a.badge}
            </Text>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}
