import { useState, type ComponentProps, type ComponentRef, type ReactNode } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';

import { liteGlass, useGlass, useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';

import { Icon } from './Icon';
import { Text } from './Text';
import { useT } from '@/core/i18n';

/** Handle for `inputRef`, e.g. to move focus to the next field. */
export type TextFieldHandle = ComponentRef<typeof TextInput>;

export interface TextFieldProps
  extends Pick<
    TextInputProps,
    | 'value'
    | 'onChangeText'
    | 'placeholder'
    | 'keyboardType'
    | 'autoCapitalize'
    | 'autoComplete'
    | 'autoCorrect'
    | 'textContentType'
    | 'returnKeyType'
    | 'onSubmitEditing'
    | 'maxLength'
    | 'editable'
    | 'multiline'
    | 'blurOnSubmit'
  > {
  label: string;
  /** Error message. Takes precedence over `helper` and marks the field invalid. */
  error?: string | null;
  /** Positive feedback, e.g. "Username is available". */
  success?: string | null;
  helper?: string;
  /** Password field with a show/hide toggle. */
  secure?: boolean;
  /** Leading glyph inside the field (brass while focused). */
  icon?: ComponentProps<typeof Icon>['name'];
  /** Content shown at the end of the input (e.g. a spinner). */
  trailing?: ReactNode;
  inputRef?: ComponentProps<typeof TextInput>['ref'];
}

const createStyles = (t: Theme) => ({
  wrap: { gap: 6 },
  box: {
    minHeight: t.layout.fieldHeight,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    borderRadius: t.radius.md,
    borderWidth: 1,
    backgroundColor: t.colors.surfaceSecondary,
    paddingHorizontal: 16,
    gap: 10,
  },
  input: { flex: 1, paddingVertical: t.spacing.md, fontSize: 15, minHeight: t.layout.minTouchTarget },
  multiline: { minHeight: 96, textAlignVertical: 'top' as const },
  toggle: { minWidth: t.layout.minTouchTarget, minHeight: t.layout.minTouchTarget, alignItems: 'center' as const, justifyContent: 'center' as const },
});

/** Labelled text input with validation feedback. All form screens use this. */
export function TextField({ label, error, success, helper, secure, icon, trailing, inputRef, multiline, ...input }: TextFieldProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors, isDark } = useTheme();
  const glass = useGlass();
  const lite = liteGlass(glass.mode, glass.intensity, isDark);
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const message = error ?? success ?? helper;
  const borderColor = error ? colors.danger : focused ? colors.primary : lite ? withAlpha(colors.glassEdge, lite.edgeAlpha) : 'transparent';
  const washFill = lite ? { backgroundColor: withAlpha(colors.glassTint, focused && !error ? Math.min(0.9, lite.fillAlpha * 1.6) : lite.fillAlpha) } : null;

  return (
    <View style={styles.wrap}>
      <Text variant="captionStrong" tone="secondary">
        {label}
      </Text>
      <View style={[styles.box, { borderColor }, washFill ?? (focused && !error ? { backgroundColor: colors.surface } : null)]}>
        {icon ? <Icon name={icon} size={20} color={focused ? colors.primary : colors.textMuted} /> : null}
        <TextInput
          ref={inputRef}
          {...input}
          multiline={multiline}
          secureTextEntry={secure && !revealed}
          accessibilityLabel={label}
          accessibilityState={{ disabled: input.editable === false }}
          accessibilityHint={error ?? undefined}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.primary}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.input, multiline && styles.multiline, { color: colors.text }]}
        />
        {trailing}
        {secure ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? t('common.textField.hidePassword') : t('common.textField.showPassword')}
            onPress={() => setRevealed((v) => !v)}
            style={styles.toggle}
            hitSlop={8}
          >
            <Icon name={revealed ? 'eye-off-outline' : 'eye-outline'} size={20} tone="secondary" />
          </Pressable>
        ) : null}
      </View>
      {message ? (
        <Text
          variant="caption"
          tone={error ? 'danger' : success ? 'accent' : 'muted'}
          accessibilityRole={error ? 'alert' : undefined}
          accessibilityLiveRegion="polite"
        >
          {message}
        </Text>
      ) : null}
    </View>
  );
}
