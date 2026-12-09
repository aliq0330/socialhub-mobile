import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { Card, ListItem, Icon } from '@/shared/components';

/** Home contribution: a door into the realtime world. */
export function LiveWorldSection() {
  return (
    <Card padded={false} onPress={() => router.push(ROUTES.world)} accessibilityLabel="Open the virtual world">
      <ListItem
        title="Virtual world"
        subtitle="Walk around shared places with other people"
        leading={<Icon name="globe-outline" size={26} tone="accent" />}
        trailing={<Icon name="chevron-forward" size={18} tone="muted" />}
        onPress={() => router.push(ROUTES.world)}
      />
    </Card>
  );
}
