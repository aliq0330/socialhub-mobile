import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { Card, Icon, IconBox, Text } from '@/shared/components';

import type { LandMap } from '../engine/land';
import { buildingName } from '../names';

/** Something about an apartment waits for me: somebody has a floor for me, or people want one in my building. */
export function DealBanner({ land, onOpen }: { land: LandMap; onOpen: (area: string, no: number) => void }) {
  const t = useT();
  const { mine } = land;
  const asked = land.asks > 0 && mine?.flat ? mine : null;
  // two at most, so that the map stays in view; the next one follows when one was answered
  return (
    <>
      {asked ? <Waiting title={t('map.building.asked', { count: land.asks })} note={t('map.building.askedNote')} onPress={() => onOpen(asked.area, asked.no)} /> : null}
      {land.deals.slice(0, asked ? 1 : 2).map((d) => (
        <Waiting key={d.building} title={t(d.kind === 'invite' ? 'map.building.invited' : 'map.building.agreed', { name: buildingName(t, d.name), from: d.from })} note={t('map.building.invitedNote')} onPress={() => onOpen(d.area, d.no)} />
      ))}
    </>
  );
}

function Waiting({ title, note, onPress }: { title: string; note: string; onPress: () => void }) {
  return (
    <Card onPress={onPress}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} accessibilityLiveRegion="polite">
        <IconBox icon="building" size={40} />
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong" numberOfLines={2}>
            {title}
          </Text>
          <Text variant="caption" tone="secondary">
            {note}
          </Text>
        </View>
        <Icon name="chevron-right" size={20} />
      </View>
    </Card>
  );
}
