import { Pressable, TextInput, View } from 'react-native';
import { useEffect, useRef, useState, type ComponentRef } from 'react';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';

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

/**
 * The one search input: a pill with a search glyph, accent ring while focused, clear button when it has text.
 *
 * The field keeps its own text while somebody types, and `value` is written into it only when the screen changed it (the clear button).
 * Writing every letter back moves the cursor on a busy screen, and the next letter then lands in front of the others (reported by the
 * owner on 2026-12-29: "the writing goes from right to left"). The direction is fixed too: the app has no language written from the right.
 */
export function SearchField({ value, onChangeText, placeholder, onSubmit, autoFocus }: SearchFieldProps) {
  const t = useT();
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  /** What stands in the field. */
  const typed = useRef(value);
  /** A new text from the screen (not just an empty one) is a new field that starts with it. */
  const [start, setStart] = useState({ text: value, n: 0 });
  useEffect(() => {
    if (value === typed.current) return;
    typed.current = value;
    if (value === '') input.current?.clear();
    else setStart((s) => ({ text: value, n: s.n + 1 }));
  }, [value]);
  return (
    <View style={{ height: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, borderRadius: 24, backgroundColor: colors.surface, borderWidth: 1, borderColor: focused ? colors.primaryInk : 'transparent' }}>
      <Icon name="search" size={18} color={colors.textSecondary} />
      <TextInput
        key={start.n}
        ref={input}
        defaultValue={start.text}
        onChangeText={(text) => {
          typed.current = text;
          onChangeText(text);
        }}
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
        style={withFont({ flex: 1, minWidth: 0, color: colors.text, fontSize: 14, paddingVertical: 0, height: '100%', textAlign: 'left', writingDirection: 'ltr', outlineWidth: 0, outlineStyle: 'solid' })}
      />
      {value.length > 0 ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.shared.clear')} hitSlop={10} onPress={() => onChangeText('')}>
          <Icon name="close" size={18} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}
