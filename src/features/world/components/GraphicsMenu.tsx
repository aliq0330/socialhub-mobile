import { useGraphicsNow } from '@/core/gl/memory';
import type { GraphicsView } from '@/core/gl/memory';
import { useT } from '@/core/i18n';
import { ActionMenu, type MenuAction } from '@/shared/components';
import { useSettingsStore, type GraphicsQuality } from '@/store/settingsStore';

const OPTIONS: GraphicsQuality[] = ['auto', 'low', 'medium', 'high'];

/** The graphics quality of every 3D view, to choose from the settings or right where it is felt. `view`: what "automatic" has chosen there is shown. */
export function GraphicsMenu({ visible, view, onClose }: { visible: boolean; view?: GraphicsView; onClose: () => void }) {
  const t = useT();
  const quality = useSettingsStore((s) => s.graphicsQuality);
  const setQuality = useSettingsStore((s) => s.setGraphicsQuality);
  const now = useGraphicsNow((s) => (view ? s[view] : undefined));
  const actions = OPTIONS.map((q): MenuAction => {
    const label = q === 'auto' && quality === 'auto' && now ? t('multiplayer.quality.autoNow', { level: t(`multiplayer.quality.level.${now}`) }) : t(`multiplayer.quality.level.${q}`);
    return { key: q, label, selected: quality === q, onPress: () => setQuality(q) };
  });
  return <ActionMenu visible={visible} title={t('multiplayer.quality.title')} onClose={onClose} actions={actions} />;
}
