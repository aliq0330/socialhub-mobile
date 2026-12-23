import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { ImageTile, SectionHeader } from '@/shared/components';

/** "My home" on my own profile. */
export function MyHomeSection() {
  const t = useT();
  const open = () => router.push(ROUTES.homes);
  return (
    <View style={{ gap: 12 }}>
      <SectionHeader flush title={t('homes.hub.title')} actionLabel={t('homes.hub.open')} onActionPress={open} />
      {/* eslint-disable-next-line @typescript-eslint/no-require-imports */}
      <ImageTile source={require('../../../../assets/homes/cover.jpg') as number} height={200} radius={28} title={t('homes.hub.build')} subtitle={t('homes.hub.buildNote')} onPress={open} accessibilityLabel={t('homes.hub.build')} />
    </View>
  );
}
