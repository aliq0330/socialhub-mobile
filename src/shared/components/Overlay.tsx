import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { useT } from '@/core/i18n';
import { ReadingSide } from '@/core/theme';

import { WindowOverlay } from './windowOverlay';

/**
 * Something over the whole screen, shown from wherever it belongs. By itself a picture for a moment (a gift that opens): a tap ends it early.
 * With `live` it is a page that is used (the settings of a game): it closes only from within, and gestures work in it.
 */
export function Overlay({ onClose, live = false, children }: { onClose(): void; live?: boolean; children: ReactNode }) {
  const t = useT();
  return (
    <Modal visible transparent animationType={live ? 'fade' : 'none'} statusBarTranslucent onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      {live ? <GestureHandlerRootView style={{ flex: 1 }}><ReadingSide>{children}</ReadingSide><WindowOverlay /></GestureHandlerRootView> : (
        <ReadingSide>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.shared.close')} onPress={onClose} style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>{children}</View>
        </ReadingSide>
      )}
    </Modal>
  );
}
