import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStyles, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  content: { flexGrow: 1, paddingHorizontal: 24, gap: 30 },
  titles: { gap: 8 },
  form: { gap: 14 },
  footer: { alignItems: 'center' as const, paddingTop: t.spacing.sm },
});

interface AuthLayoutProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Secondary links under the form (e.g. "Already have an account?"). */
  footer?: ReactNode;
}

/**
 * Shared frame for every authentication screen: scrolls, avoids the keyboard on iOS and
 * Android, respects safe areas, and keeps taps working while the keyboard is open.
 * Display headline, one line of help, the form (fields 14 apart), then the footer link.
 */
export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: 12, paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.titles}>
          <Text variant="display" accessibilityRole="header">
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
