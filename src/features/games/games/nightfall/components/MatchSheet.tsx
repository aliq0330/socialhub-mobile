import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';

/**
 * The menus over a running match (pause, buy, settings). It is a plain view over the match and NOT a native Modal: on iOS a Modal
 * is a second view controller that may pick its own orientation, which turns the locked landscape screen and rebuilds the 3D view
 * under it (Expo Go closed when settings opened). A plain view keeps one screen, one orientation and one GL context.
 */
const createStyles = (t: Theme) => ({
  scrim: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, backgroundColor: t.colors.overlay, alignItems: 'center' as const, justifyContent: 'center' as const },
  card: { width: '100%' as const, maxWidth: 680, maxHeight: '100%' as const, borderRadius: t.radius.lg, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border, padding: t.spacing.lg, gap: t.spacing.md },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: t.spacing.md },
  close: { width: 44, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const, marginRight: -10, marginVertical: -8 },
});

export function MatchSheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  if (!visible) return null;
  const pad = { paddingLeft: insets.left + 12, paddingRight: insets.right + 12, paddingTop: Math.max(insets.top, 8) + 4, paddingBottom: Math.max(insets.bottom, 8) + 4 };
  return (
    <View style={[styles.scrim, pad]} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.shared.close')} />
      <View style={styles.card}>
        <View style={styles.head}>
          <Text variant="heading" style={{ flex: 1 }} accessibilityRole="header">{title}</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.shared.close')} style={styles.close}>
            <Icon name="close" size={22} tone="secondary" />
          </Pressable>
        </View>
        {children}
      </View>
    </View>
  );
}
