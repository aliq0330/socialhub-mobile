import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { Card, Icon, IconBox, Text } from '@/shared/components';

import type { LandMap } from '../engine/land';

/** Something about an apartment waits for me: somebody has a floor for me, or people want one in my building. */
export function DealBanner({ land, onOpen }: { land: LandMap; onOpen: (area: string, no: number) => void }) {
  const t = useT();
  const deal = land.deals[0];
  const { mine } = land;
  if (!deal && !(land.asks > 0 && mine?.flat)) return null;
  const at = deal ?? mine!;
  return (
    <Card onPress={() => onOpen(at.area, at.no)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} accessibilityLiveRegion="polite">
        <IconBox icon="building" size={40} />
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong" numberOfLines={2}>
            {deal ? t(deal.kind === 'invite' ? 'map.building.invited' : 'map.building.agreed', { name: deal.name, from: deal.from }) : t('map.building.asked', { count: land.asks })}
          </Text>
          <Text variant="caption" tone="secondary">
            {t(deal ? 'map.building.invitedNote' : 'map.building.askedNote')}
          </Text>
        </View>
        <Icon name="chevron-right" size={20} />
      </View>
    </Card>
  );
}
