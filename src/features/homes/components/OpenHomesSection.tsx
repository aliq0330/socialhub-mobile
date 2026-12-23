import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { Card, Notice, SectionHeader } from '@/shared/components';

import { useOpenHomes } from '../hooks/useOpenHomes';
import { useVisit } from '../hooks/useVisit';
import { OpenHomeRow } from './OpenHomeRow';

/** Homes of friends and open homes on the home feed; nothing is shown while there are none. */
export function OpenHomesSection() {
  const t = useT();
  const { data } = useOpenHomes();
  const { visit, busy, problem } = useVisit();
  if (!data?.length) return null;
  return (
    <View style={{ gap: 12 }}>
      <SectionHeader flush title={t('homes.hub.openHomes')} actionLabel={t('homes.hub.mine')} onActionPress={() => router.push(ROUTES.homes)} />
      <Card>
        {data.slice(0, 3).map((h) => (
          <OpenHomeRow key={h.ownerId} home={h} busy={busy === h.ownerId} onVisit={(id) => void visit(id)} />
        ))}
      </Card>
      {problem ? <Notice tone="error" message={problem} /> : null}
    </View>
  );
}
