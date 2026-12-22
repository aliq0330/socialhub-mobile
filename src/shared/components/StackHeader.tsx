import type { NativeStackHeaderProps } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';

import { IconButton } from './IconButton';
import { Text } from './Text';

/** The header of every pushed screen: round back button, title, the screen's `headerRight` actions. */
export function StackHeader({ navigation, options, route, back }: NativeStackHeaderProps) {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const title = typeof options.title === 'string' ? options.title : route.name;
  const custom = typeof options.headerTitle === 'function' ? options.headerTitle({ children: title, tintColor: colors.text }) : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: insets.top + 54, paddingTop: insets.top, paddingBottom: 10, paddingHorizontal: 16, backgroundColor: colors.backdrop[0] }}>
      {back ? <IconButton icon="chevron-left" label={t('common.shared.back')} onPress={() => navigation.goBack()} /> : null}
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
