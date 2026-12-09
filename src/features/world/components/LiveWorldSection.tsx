import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { Card, ListItem, Icon } from '@/shared/components';
import { useT } from '@/core/i18n';

/** Home contribution: a door into the realtime world. */
export function LiveWorldSection() {
  const t = useT();
  return (
    <Card padded={false} onPress={() => router.push(ROUTES.world)} accessibilityLabel={t('multiplayer.liveWorldSection.openVirtualWorld')}>
      <ListItem
        title={t('common.shared.virtualWorld')}
        subtitle={t('multiplayer.liveWorldSection.walkAroundSharedPlacesOther')}
        leading={<Icon name="globe-outline" size={26} tone="accent" />}
        trailing={<Icon name="chevron-forward" size={18} tone="muted" />}
        onPress={() => router.push(ROUTES.world)}
      />
    </Card>
  );
}
