import { useState } from 'react';

import { useT } from '@/core/i18n';
import { useIsModuleAvailable } from '@/core/modules';
import { WorldDiscoverScreen } from '@/features/world';

import { manifest } from '../manifest';
import { WorldMapScreen } from './WorldMapScreen';

/** The Dünya tab opens with the map; the list of venues is one tap away and stands in when the map cannot be drawn. */
export function WorldTabScreen() {
  const t = useT();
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
  return <WorldMapScreen onList={() => setList(true)} onFail={setFailed} />;
}
