import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { useT } from '@/core/i18n';
import { ReadingSide } from '@/core/theme';

/** Something over the whole screen for a moment (a gift that opens), shown from wherever it belongs. A tap ends it early. */
export function Overlay({ onClose, children }: { onClose(): void; children: ReactNode }) {
  const t = useT();
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <ReadingSide>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.shared.close')} onPress={onClose} style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>{children}</View>
      </ReadingSide>
    </Modal>
  );
}
