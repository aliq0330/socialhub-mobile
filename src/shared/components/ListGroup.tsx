import { Children, isValidElement, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useTheme } from '@/core/theme';

import { Card } from './Card';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

/** A card holding settings-style rows separated by hairlines. */
export function ListGroup({ children, title }: { children: ReactNode; title?: string }) {
  const { colors } = useTheme();
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <View style={{ gap: 8 }}>
      {title ? (
        <Text variant="overline" style={{ paddingLeft: 4 }} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      <Card padded={false}>
        {items.map((child, i) => (
          <View key={child.key ?? i} style={i < items.length - 1 ? { borderBottomWidth: 1, borderBottomColor: colors.border } : null}>
            {child}
          </View>
        ))}
      </Card>
    </View>
  );
}

interface ListRowProps {
  title: string;
  subtitle?: string;
  /** Right-aligned value text (e.g. the current language). */
  value?: string;
  icon?: IconName;
  onPress?: () => void;
  /** Control shown at the end (Toggle, Check, Badge…). */
  trailing?: ReactNode;
  /** Chevron shown when pressable (default true). */
  chevron?: boolean;
  danger?: boolean;
  disabled?: boolean;
}

/** One row of a ListGroup, min height 50, 16 side padding. */
export function ListRow({ title, subtitle, value, icon, onPress, trailing, chevron = true, danger, disabled }: ListRowProps) {
  const { colors } = useTheme();
  const body = (
    <>
      {icon ? <Icon name={icon} size={20} color={danger ? colors.danger : colors.textSecondary} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="body" style={danger ? { color: colors.danger } : undefined} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="secondary" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="caption" tone="secondary" numberOfLines={1} style={{ maxWidth: '45%' }}>
          {value}
        </Text>
      ) : null}
      {trailing}
      {onPress && chevron && !trailing ? <Icon name="chevron-right" size={18} color={colors.textMuted} /> : null}
    </>
  );
  const row = { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 8, minHeight: 50, opacity: disabled ? 0.5 : 1 } as const;
  if (!onPress) return <View style={row}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled} onPress={onPress} style={({ pressed }) => [row, pressed && { backgroundColor: colors.surfaceSecondary }]}>
      {body}
    </Pressable>
  );
}
