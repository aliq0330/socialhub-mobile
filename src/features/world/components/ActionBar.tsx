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
  compactBtn: { minWidth: 44, minHeight: 44, borderRadius: 22, borderWidth: 1, paddingHorizontal: 0 },
  compactRow: { justifyContent: 'flex-end' as const, flexWrap: 'nowrap' as const },
  badge: { position: 'absolute' as const, top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primary },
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

/**
 * Row of round action buttons (emotes, chat, players, ...). `compact` is the small 44 pt version for the second row under the top bar: the count
 * badge then sits on the button's corner instead of under the icon.
 */
export function ActionBar({ actions, compact = false }: { actions: readonly ActionDef[]; compact?: boolean }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={[styles.row, compact && styles.compactRow]}>
      {actions.map((a) => (
        <Pressable
          key={a.id}
          onPress={a.onPress}
          disabled={a.disabled}
          accessibilityRole="button"
          accessibilityLabel={a.label}
          accessibilityState={{ selected: a.active, disabled: a.disabled }}
          style={({ pressed }) => [styles.btn, compact && styles.compactBtn, a.active && styles.on, a.disabled && styles.disabled, pressed && styles.pressed]}
        >
          <Icon name={a.icon} size={compact ? 20 : 22} color={a.active ? colors.primary : colors.text} />
          {a.badge && compact ? (
            <View style={styles.badge}>
              <Text variant="caption" style={{ color: colors.onPrimary, fontSize: 11, lineHeight: 14, fontWeight: '700' }}>
                {a.badge}
              </Text>
            </View>
          ) : a.badge ? (
            <Text variant="caption" tone="muted">
              {a.badge}
            </Text>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}
