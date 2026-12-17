import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';

import { IconButton } from './IconButton';

/**
 * Top row of a detail screen that has no native header: a ghost back button, a spacer, and ghost icon actions on the right.
 * Sits inside a `Screen safeTop` (which adds the status-bar inset).
 */
export function NavBar({ right, onBack }: { right?: ReactNode; onBack?: () => void }) {
  const t = useT();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: -8, marginRight: -8, marginTop: -8, marginBottom: -8 }}>
      <IconButton icon="chevron-left" variant="ghost" label={t('common.shared.back')} onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} />
      <View style={{ flex: 1 }} />
      {right}
    </View>
  );
}
