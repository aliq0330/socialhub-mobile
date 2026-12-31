import { useState, type ComponentProps, type ComponentRef, type ReactNode } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';

import { useStyles, useInputSide, useTheme, type Theme } from '@/core/theme';

import { Icon } from './Icon';
import { Text, withFont } from './Text';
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
    | 'onEndEditing'
    | 'maxLength'
    | 'editable'
    | 'multiline'
    | 'autoFocus'
    | 'blurOnSubmit'
  > {
  label: string;
  /** Error message. Takes precedence over `helper` and marks the field invalid. */
  error?: string | null;
  /** Positive feedback, e.g. "Username is available". An empty string shows only the check mark. */
  success?: string | null;
  helper?: string;
  /** Password field with a show/hide toggle. */
  secure?: boolean;
  /** Leading glyph inside the field (brass while focused). */
  icon?: ComponentProps<typeof Icon>['name'];
  /** Content shown at the end of the input (e.g. a spinner). */
  trailing?: ReactNode;
  inputRef?: ComponentProps<typeof TextInput>['ref'];
  /** Height of a tall text box (the composer). */
  boxHeight?: number;
}

const createStyles = (t: Theme) => ({
  wrap: { gap: 6 },
  label: { marginStart: 4, lineHeight: 15, color: t.colors.textSecondary, fontWeight: '600' as const },
  box: {
    minHeight: t.layout.fieldHeight,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    borderRadius: t.radius.buttonSmall,
    borderWidth: 1,
    backgroundColor: t.colors.surface,
    paddingHorizontal: 16,
    gap: 10,
  },
  input: { flex: 1, paddingVertical: t.spacing.md, fontSize: 14, minHeight: t.layout.minTouchTarget, outlineWidth: 0, outlineStyle: 'solid' as const },
  multiline: { minHeight: 90, textAlignVertical: 'top' as const },
  toggle: { minWidth: t.layout.minTouchTarget, minHeight: t.layout.minTouchTarget, alignItems: 'center' as const, justifyContent: 'center' as const },
});

/** Labelled text input with validation feedback. All form screens use this. */
export function TextField({ label, error, success, helper, secure, icon, trailing, inputRef, multiline, boxHeight, ...input }: TextFieldProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const inputSide = useInputSide();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const message = error ?? success ?? helper;
  const borderColor = error ? colors.danger : focused ? colors.primaryInk : colors.border;

  return (
    <View style={styles.wrap}>
      <Text variant="caption" style={styles.label}>
        {label}
      </Text>
      <View style={[styles.box, multiline && { alignItems: 'flex-start' }, boxHeight !== undefined && { minHeight: boxHeight }, { borderColor }]}>
        {icon ? (
          <View style={multiline ? { paddingTop: 16 } : null}>
            <Icon name={icon} size={18} color={colors.textSecondary} />
          </View>
        ) : null}
        <TextInput
          ref={inputRef}
          {...input}
          multiline={multiline}
          secureTextEntry={secure && !revealed}
          accessibilityLabel={label}
          accessibilityState={{ disabled: input.editable === false }}
          accessibilityHint={error ?? undefined}
          placeholderTextColor={colors.textSecondary}
          selectionColor={colors.primaryInk}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={withFont([styles.input, multiline && styles.multiline, { color: colors.text }, inputSide])}
        />
        {success != null ? <Icon name="checkmark" size={18} color={colors.success} /> : null}
        {trailing}
        {secure ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? t('common.textField.hidePassword') : t('common.textField.showPassword')}
            onPress={() => setRevealed((v) => !v)}
            style={styles.toggle}
            hitSlop={8}
          >
            <Text variant="captionStrong">{revealed ? t('common.textField.hide') : t('common.textField.show')}</Text>
          </Pressable>
        ) : null}
      </View>
      {message ? (
        <Text
          variant="caption"
          tone={error ? 'danger' : success ? 'success' : 'secondary'}
          accessibilityRole={error ? 'alert' : undefined}
          accessibilityLiveRegion="polite"
          style={{ marginStart: 4 }}
        >
          {message}
        </Text>
      ) : null}
    </View>
  );
}
