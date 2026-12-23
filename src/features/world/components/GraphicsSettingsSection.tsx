import { useState } from 'react';

import { useT } from '@/core/i18n';
import { ListGroup, ListRow } from '@/shared/components';
import { useSettingsStore } from '@/store/settingsStore';

import { GraphicsMenu } from './GraphicsMenu';

/** Settings → 3D graphics: one choice for rooms, the map and the homes. */
export function GraphicsSettingsSection() {
  const t = useT();
  const quality = useSettingsStore((s) => s.graphicsQuality);
  const [open, setOpen] = useState(false);
  return (
    <ListGroup title={t('multiplayer.quality.section')}>
      <ListRow
        icon="cube"
        title={t('multiplayer.quality.title')}
        subtitle={t(`multiplayer.quality.hint.${quality}`)}
        value={t(`multiplayer.quality.level.${quality}`)}
        onPress={() => setOpen(true)}
      />
      <GraphicsMenu visible={open} onClose={() => setOpen(false)} />
    </ListGroup>
  );
}
