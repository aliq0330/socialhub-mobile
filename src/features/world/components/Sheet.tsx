import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  // no dimming behind the sheet: the room stays fully visible; a tap outside still closes it
  backdrop: { flex: 1, justifyContent: 'flex-end' as const },
  sheet: {
    maxHeight: '78%' as const,
    backgroundColor: t.colors.surface,
    borderTopLeftRadius: t.radius.xl,
    borderTopRightRadius: t.radius.xl,
    borderWidth: 1,
    borderColor: t.colors.border,
    padding: t.spacing.lg,
    gap: t.spacing.md,
    elevation: 12,
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
  },
  header: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const },
  close: { minWidth: t.layout.minTouchTarget, minHeight: t.layout.minTouchTarget, alignItems: 'center' as const, justifyContent: 'center' as const },
});

interface SheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** Bottom sheet used for players, chat, emotes, profile card, settings and connection status. */
export function Sheet({ visible, title, onClose, children }: SheetProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('common.shared.close')}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <View style={styles.header}>
              <Text variant="subheading">{title}</Text>
              <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel={t('common.shared.close')}>
                <Icon name="close" size={22} tone="secondary" />
              </Pressable>
            </View>
            {children}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
