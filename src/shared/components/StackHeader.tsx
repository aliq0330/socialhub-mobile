import { useRouter, type NativeStackHeaderProps } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';

import { IconButton } from './IconButton';
import { Text } from './Text';

/** Height of the header under the status bar. */
const STACK_HEADER_HEIGHT = 54;

/** Where a screen under the header begins: what `KeyboardAvoidingView` needs as its offset. */
export function useStackHeaderHeight(): number {
  return useSafeAreaInsets().top + STACK_HEADER_HEIGHT;
}

/**
 * The header of every pushed screen: round back button, title, the screen's `headerRight` actions. A screen opened directly (a link, a refreshed
 * web page) has nothing behind it: the button leads home there, so nobody is stuck.
 */
export function StackHeader({ navigation, options, route, back }: NativeStackHeaderProps) {
  const t = useT();
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const title = typeof options.title === 'string' ? options.title : route.name;
  const custom = typeof options.headerTitle === 'function' ? options.headerTitle({ children: title, tintColor: colors.text }) : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: insets.top + STACK_HEADER_HEIGHT, paddingTop: insets.top, paddingBottom: 10, paddingHorizontal: 16, backgroundColor: colors.backdrop[0] }}>
      {options.headerBackVisible === false ? null : back || navigation.canGoBack() ? <IconButton icon="chevron-left" label={t('common.shared.back')} onPress={() => navigation.goBack()} /> : <IconButton icon="home" label={t('navigation.tabs.home')} onPress={() => router.replace('/')} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        {custom ?? (
          <Text variant="heading" numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
        )}
      </View>
      {options.headerRight ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{options.headerRight({ canGoBack: !!back, tintColor: colors.text })}</View> : null}
    </View>
  );
}
