import { Pressable, TextInput, View } from 'react-native';
import { useState } from 'react';

import { useT } from '@/core/i18n';
import { useInputSide, useTheme } from '@/core/theme';

import { Icon } from './Icon';
import { withFont } from './Text';

interface SearchFieldProps {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  /** Kept for older call sites; the field is 48 high everywhere. */
  height?: 52 | 44;
  onSubmit?: () => void;
  autoFocus?: boolean;
}

/** The one search input: a pill with a search glyph, accent ring while focused, clear button when it has text. */
export function SearchField({ value, onChangeText, placeholder, onSubmit, autoFocus }: SearchFieldProps) {
  const t = useT();
  const { colors } = useTheme();
  const inputSide = useInputSide();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ height: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, borderRadius: 24, backgroundColor: colors.surface, borderWidth: 1, borderColor: focused ? colors.primaryInk : 'transparent' }}>
      <Icon name="search" size={18} color={colors.textSecondary} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        selectionColor={colors.primaryInk}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        autoFocus={autoFocus}
        onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={placeholder}
        style={withFont([{ flex: 1, minWidth: 0, color: colors.text, fontSize: 14, paddingVertical: 0, height: '100%', outlineWidth: 0, outlineStyle: 'solid' }, inputSide])}
      />
      {value.length > 0 ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.shared.clear')} hitSlop={10} onPress={() => onChangeText('')}>
          <Icon name="close" size={18} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}
