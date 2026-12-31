import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { ScreenStack, ScreenStackItem } from 'react-native-screens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { ReadingSide, useGlass, useTheme } from '@/core/theme';

import { Icon } from './Icon';
import { Text } from './Text';

interface NativeSheetProps {
  visible: boolean;
  title?: string;
  onClose: () => void;
  children: ReactNode;
}

/** The sheet is added a moment after its (empty) stack exists: UIKit presents a modal screen that is pushed, not one that is there from the start. */
const PRESENT_DELAY_MS = 60;
/** Time the dismiss animation needs before the empty stack is removed. */
const UNMOUNT_DELAY_MS = 700;

/**
 * iOS only (docs/LIQUID-GLASS.md, "native look"): a real UIKit form sheet (`UISheetPresentationController`) through react-native-screens.
 * UIKit draws the grabber, the corners, the swipe-down dismissal and, on iOS 26, the Liquid Glass material. The children stay in the
 * app's own React tree (no route, no store), so inputs and state behave exactly as in the regular `Sheet`.
 * The tiny stack is a 0×0 host: the sheet itself is presented over the whole screen by UIKit.
 */
export function NativeSheet({ visible, title, onClose, children }: NativeSheetProps) {
  const t = useT();
  const { colors } = useTheme();
  const glass = useGlass();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(false);
  const [presented, setPresented] = useState(false);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      const id = setTimeout(() => setPresented(true), PRESENT_DELAY_MS);
      return () => clearTimeout(id);
    }
    setPresented(false);
    const id = setTimeout(() => setMounted(false), UNMOUNT_DELAY_MS);
    return () => clearTimeout(id);
  }, [visible]);

  if (!mounted) return null;

  // With the system's glass material behind it the content must be see-through; without it (iOS < 26) the sheet needs a solid fill.
  const fill = glass.mode === 'native' ? 'transparent' : colors.surface;

  return (
    <View pointerEvents="none" style={styles.host}>
      <ScreenStack style={styles.host}>
        <ScreenStackItem screenId="sheet-base" activityState={2} headerConfig={{ hidden: true }} style={StyleSheet.absoluteFill}>
          <View style={StyleSheet.absoluteFill} />
        </ScreenStackItem>
        {presented ? (
          <ScreenStackItem
            screenId="sheet"
            activityState={2}
            stackPresentation="formSheet"
            sheetAllowedDetents="fitToContents"
            sheetGrabberVisible
            sheetCornerRadius={28}
            headerConfig={{ hidden: true }}
            onDismissed={onClose}
            style={StyleSheet.absoluteFill}
            contentStyle={{ backgroundColor: fill }}
          >
            <ReadingSide style={{}}>
            <KeyboardAvoidingView behavior="padding" enabled={Platform.OS === 'ios'}>
              <View style={{ maxHeight: height * 0.82, paddingHorizontal: 20, paddingTop: 22, paddingBottom: Math.max(insets.bottom, 12) + 8, gap: 14 }}>
                {title ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text variant="heading" style={{ flex: 1 }} accessibilityRole="header">
                      {title}
                    </Text>
                    <Pressable
                      onPress={onClose}
                      accessibilityRole="button"
                      accessibilityLabel={t('common.shared.close')}
                      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginEnd: -10 }}
                    >
                      <Icon name="close" size={22} tone="secondary" />
                    </Pressable>
                  </View>
                ) : null}
                {children}
              </View>
            </KeyboardAvoidingView>
            </ReadingSide>
          </ScreenStackItem>
        ) : null}
      </ScreenStack>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', width: 0, height: 0 },
});
