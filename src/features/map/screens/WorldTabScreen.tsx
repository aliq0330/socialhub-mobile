import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { useT } from '@/core/i18n';
import { useIsModuleAvailable } from '@/core/modules';
import { LeftToRight } from '@/core/theme';
import { useVisit } from '@/features/homes';
import { WorldDiscoverScreen } from '@/features/world';

import { showMessage } from '@/shared/utils/dialog';

import { manifest } from '../manifest';
import { WorldMapScreen } from './WorldMapScreen';

/** A notification that somebody has opened their door leads here with their id: straight in. */
function useDoorOpened() {
  const t = useT();
  const homesOn = useIsModuleAvailable('homes');
  const { home } = useLocalSearchParams<{ home?: string }>();
  const { visit, problem } = useVisit();
  useEffect(() => {
    if (!home) return;
    router.setParams({ home: undefined });
    if (homesOn) void visit(home);
  }, [home, homesOn, visit]);
  useEffect(() => {
    if (problem) showMessage(t('navigation.tabs.world'), problem);
  }, [problem, t]);
}

/** The Dünya tab opens with the map; the list of venues is one tap away and stands in when the map cannot be drawn. */
export function WorldTabScreen() {
  const t = useT();
  useDoorOpened();
  const available = useIsModuleAvailable(manifest.id);
  const [list, setList] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  if (!available) return <WorldDiscoverScreen />;
  if (list || failed !== null) {
    return (
      <WorldDiscoverScreen
        notice={failed === null ? undefined : t('map.surface.failed', { reason: failed.slice(0, 80) })}
        onMap={() => {
          setList(false);
          setFailed(null);
        }}
      />
    );
  }
  return <LeftToRight><WorldMapScreen onList={() => setList(true)} onFail={setFailed} /></LeftToRight>;
}
