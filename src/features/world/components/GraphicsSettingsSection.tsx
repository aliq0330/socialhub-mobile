import { useState } from 'react';

import { useT } from '@/core/i18n';
import { ActionMenu, ListGroup, ListRow } from '@/shared/components';
import { useSettingsStore, type GraphicsQuality } from '@/store/settingsStore';

const OPTIONS: GraphicsQuality[] = ['auto', 'low', 'medium', 'high'];

/** Settings → 3D graphics: the quality profile of the room view (rendering/three/quality.ts). */
export function GraphicsSettingsSection() {
  const t = useT();
  const quality = useSettingsStore((s) => s.graphicsQuality);
  const setQuality = useSettingsStore((s) => s.setGraphicsQuality);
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
      <ActionMenu
        visible={open}
        title={t('multiplayer.quality.title')}
        onClose={() => setOpen(false)}
        actions={OPTIONS.map((q) => ({ key: q, label: t(`multiplayer.quality.level.${q}`), selected: quality === q, onPress: () => setQuality(q) }))}
      />
    </ListGroup>
  );
}
