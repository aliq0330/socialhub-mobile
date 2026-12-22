import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';

import { IconButton } from './IconButton';
import { Text } from './Text';

/**
 * Top row of a detail screen that has no native header: a round back button, an optional title and the screen's actions.
 * Sits inside a `Screen safeTop` (which adds the status-bar inset).
 */
export function NavBar({ right, onBack, title, subtitle }: { right?: ReactNode; onBack?: () => void; title?: string; subtitle?: string }) {
  const t = useT();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <IconButton icon="chevron-left" label={t('common.shared.back')} onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} />
      <View style={{ flex: 1, minWidth: 0 }}>
        {title ? (
          <Text variant="heading" numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
        ) : null}
        {subtitle ? (
          <Text variant="caption" tone="secondary" numberOfLines={1} style={{ fontSize: 11 }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}
