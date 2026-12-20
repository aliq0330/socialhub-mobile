import { Pressable, TextInput, View } from 'react-native';
import { useState } from 'react';

import { useT } from '@/core/i18n';
import { liteGlass, useGlass, useTheme, withAlpha } from '@/core/theme';

import { Icon } from './Icon';

interface SearchFieldProps {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  /** 52 (default) or 44 (dense lists such as Messages). */
  height?: 52 | 44;
  onSubmit?: () => void;
  autoFocus?: boolean;
}

/** The one search input: a well with a search glyph, brass border while focused, clear button when it has text. */
export function SearchField({ value, onChangeText, placeholder, height = 52, onSubmit, autoFocus }: SearchFieldProps) {
  const t = useT();
  const { colors, radius, isDark } = useTheme();
  const glass = useGlass();
  const lite = liteGlass(glass.mode, glass.intensity, isDark);
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={{
        height,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 16,
        borderRadius: height === 44 ? 12 : radius.md,
        backgroundColor: lite ? withAlpha(colors.glassTint, focused ? Math.min(0.9, lite.fillAlpha * 1.6) : lite.fillAlpha) : focused ? colors.surface : colors.surfaceSecondary,
        borderWidth: 1,
        borderColor: focused ? colors.primary : lite ? withAlpha(colors.glassEdge, lite.edgeAlpha) : 'transparent',
      }}
    >
      <Icon name="search" size={height === 44 ? 18 : 20} color={colors.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.primary}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        autoFocus={autoFocus}
        onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={placeholder}
        style={{ flex: 1, minWidth: 0, color: colors.text, fontSize: 15, paddingVertical: 0, height: '100%' }}
      />
      {value.length > 0 ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.shared.clear')} hitSlop={10} onPress={() => onChangeText('')}>
          <Icon name="close" size={18} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}
