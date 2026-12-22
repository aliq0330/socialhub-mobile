import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { IconButton, Text } from '@/shared/components';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  content: { flexGrow: 1, paddingHorizontal: 20 },
  back: { alignSelf: 'flex-start' as const },
  head: { marginBottom: 8 },
  title: { fontSize: 34, lineHeight: 38, marginTop: 20, marginBottom: 8 },
});

interface AuthLayoutProps {
  /** Omit on the screens that are a centred message (e-mail check). */
  title?: string;
  subtitle?: string;
  children: ReactNode;
  /** Where the back button leads when there is no history (a link opened directly). */
  backTo?: '/welcome' | '/login' | '/sign-up';
  /** Replaces the default "go back" (leaving a password recovery also signs that session out). */
  onBack?: () => void;
  gap?: number;
}

/**
 * Shared frame for every authentication screen: scrolls, avoids the keyboard on iOS and Android, respects safe areas, and keeps
 * taps working while the keyboard is open. A round back button, the large headline with one line of help, then the form.
 */
export function AuthLayout({ title, subtitle, children, backTo = '/welcome', onBack, gap = 14 }: AuthLayoutProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace(backTo)));
  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        contentContainerStyle={[styles.content, { gap, paddingTop: insets.top + 4, paddingBottom: insets.bottom + 20 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        showsVerticalScrollIndicator={false}
      >
        <View style={title ? styles.head : null}>
          <View style={styles.back}>
            <IconButton icon="chevron-back" label={t('common.shared.back')} onPress={back} />
          </View>
          {title ? (
            <Text variant="display" accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
          ) : null}
          {subtitle ? (
            <Text variant="body" tone="secondary">
              {subtitle}
            </Text>
          ) : null}
        </View>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
