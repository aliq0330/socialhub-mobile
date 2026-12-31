import { Children, isValidElement, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useTheme } from '@/core/theme';

import { Icon, type IconName } from './Icon';
import { IconBox } from './IconBox';
import { Text } from './Text';

/** A card holding rows separated by hairlines, with the thick lower edge of every surface. */
export function ListGroup({ children, title }: { children: ReactNode; title?: string }) {
  const { colors, radius } = useTheme();
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <View style={{ gap: 8 }}>
      {title ? (
        <Text variant="overline" style={{ paddingStart: 4 }} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      <View style={{ borderRadius: radius.xl, backgroundColor: colors.surface, borderBottomWidth: 4, borderBottomColor: colors.edge, paddingHorizontal: 14, paddingVertical: 2 }}>
        {items.map((child, i) => (
          <View key={child.key ?? i} style={i < items.length - 1 ? { borderBottomWidth: 1, borderBottomColor: colors.border } : null}>
            {child}
          </View>
        ))}
      </View>
    </View>
  );
}

interface ListRowProps {
  title: string;
  subtitle?: string;
  /** Right-aligned value text (e.g. the current language). */
  value?: string;
  icon?: IconName;
  /** Colour of the icon box (one of `colors.accents`); the box is grey without it. */
  iconColor?: string;
  /** Any element in front of the text instead of the icon box (an avatar, a picture). */
  leading?: ReactNode;
  onPress?: () => void;
  /** Control shown at the end (Toggle, Check, Badge…). */
  trailing?: ReactNode;
  /** Buttons at the end that do something of their own: beside the row's press area, not inside it (a screen reader can then reach them). */
  actions?: ReactNode;
  /** Chevron shown when pressable (default true). */
  chevron?: boolean;
  danger?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
}

/** One row of a ListGroup: 44 pt icon box, 14 px title, 12 px line under it, at least 72 high (56 of content, as in the design). */
export function ListRow({ title, subtitle, value, icon, iconColor, leading, onPress, trailing, actions, chevron = true, danger, disabled, accessibilityLabel }: ListRowProps) {
  const { colors } = useTheme();
  const body = (
    <>
      {leading ?? (icon ? <IconBox icon={icon} color={iconColor} /> : null)}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="bodyStrong" style={danger ? { color: colors.danger } : undefined} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="secondary" numberOfLines={2} style={{ marginTop: 2 }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="caption" tone="secondary" numberOfLines={1} style={{ maxWidth: '45%' }}>
          {value}
        </Text>
      ) : null}
      {trailing ? <View>{trailing}</View> : null}
      {onPress && chevron && !trailing && !actions ? <Icon name="chevron-right" size={18} color={colors.textSecondary} /> : null}
    </>
  );
  const row = { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, minHeight: 72, opacity: disabled ? 0.5 : 1 } as const;
  if (!onPress) return <View style={row}>{body}{actions ? <View>{actions}</View> : null}</View>;
  if (actions) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} disabled={disabled} onPress={onPress} style={({ pressed }) => [row, { flex: 1, minWidth: 0 }, pressed && { opacity: 0.7 }]}>
          {body}
        </Pressable>
        <View>{actions}</View>
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} disabled={disabled} onPress={onPress} style={({ pressed }) => [row, pressed && { opacity: 0.7 }]}>
      {body}
    </Pressable>
  );
}
