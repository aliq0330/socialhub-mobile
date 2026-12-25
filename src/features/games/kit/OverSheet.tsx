import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { IconButton, Text } from '@/shared/components';

const createStyles = (t: Theme) => ({
  scrim: { ...StyleSheet.absoluteFill, alignItems: 'center' as const, justifyContent: 'flex-end' as const, backgroundColor: t.colors.overlay },
  card: { flexShrink: 1, width: '100%' as const, maxWidth: 600, paddingHorizontal: 16, paddingTop: 12, gap: 10, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: t.colors.background },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
});

/**
 * A sheet over a match that holds the phone on its side. A plain view and NOT a window of its own like `Sheet`: on iOS that window may choose
 * its own orientation, which turns the locked screen and rebuilds the 3D view under it (Expo Go closed that way once, see NIGHTFALL's MatchSheet).
 */
export function OverSheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  if (!visible) return null;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.scrim, { paddingLeft: insets.left, paddingRight: insets.right, paddingTop: Math.max(insets.top, 10) }]} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.shared.close')} />
      <View style={[styles.card, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <View style={styles.head}>
          <Text variant="heading" style={{ flex: 1 }} accessibilityRole="header">{title}</Text>
          <IconButton icon="close" label={t('common.shared.close')} onPress={onClose} />
        </View>
        {children}
      </View>
    </KeyboardAvoidingView>
  );
}
