import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  content: { flexGrow: 1, paddingHorizontal: t.layout.screenPadding, gap: t.spacing.xl },
  mark: {
    width: 56,
    height: 56,
    borderRadius: t.radius.lg,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: t.colors.primarySoft,
  },
  titles: { gap: t.spacing.xs },
  form: { gap: t.spacing.lg },
  footer: { gap: t.spacing.sm, alignItems: 'center' as const, paddingTop: t.spacing.sm },
});

interface AuthLayoutProps {
  title: string;
  subtitle?: string;
  icon?: IconName;
  children: ReactNode;
  /** Secondary links under the form (e.g. "Already have an account?"). */
  footer?: ReactNode;
}

/**
 * Shared frame for every authentication screen: scrolls, avoids the keyboard on iOS and
 * Android, respects safe areas, and keeps taps working while the keyboard is open.
 */
export function AuthLayout({ title, subtitle, icon = 'sparkles', children, footer }: AuthLayoutProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: 16, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.mark}>
          <Icon name={icon} size={28} color={colors.primary} />
        </View>
        <View style={styles.titles}>
          <Text variant="title" accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? (
            <Text variant="body" tone="secondary">
              {subtitle}
            </Text>
          ) : null}
        </View>
        <View style={styles.form}>{children}</View>
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
