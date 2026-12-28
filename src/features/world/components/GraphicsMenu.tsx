import { useGraphicsNow } from '@/core/gl/memory';
import type { GraphicsView } from '@/core/gl/memory';
import { useT } from '@/core/i18n';
import { ActionMenu, type MenuAction } from '@/shared/components';
import { useSettingsStore, viewQuality, type GraphicsQuality } from '@/store/settingsStore';

const OPTIONS: GraphicsQuality[] = ['auto', 'verylow', 'low', 'medium', 'high'];

/** The graphics quality of every 3D view, to choose from the settings or right where it is felt. `view`: what "automatic" has chosen there is shown;
 * `now`: the same for a venue room. The map and the homes know no very low level, so it is not offered there. */
export function GraphicsMenu({ visible, view, now: inRoom, onClose }: { visible: boolean; view?: GraphicsView; now?: Exclude<GraphicsQuality, 'auto'> | null; onClose: () => void }) {
  const t = useT();
  const quality = useSettingsStore((s) => s.graphicsQuality);
  const setQuality = useSettingsStore((s) => s.setGraphicsQuality);
  const measured = useGraphicsNow((s) => (view ? s[view] : undefined));
  const now = view ? measured : inRoom;
  const chosen = view ? viewQuality(quality) : quality;
  const actions = OPTIONS.filter((q) => !view || q !== 'verylow').map((q): MenuAction => {
    const label = q === 'auto' && quality === 'auto' && now ? t('multiplayer.quality.autoNow', { level: t(`multiplayer.quality.level.${now}`) }) : t(`multiplayer.quality.level.${q}`);
    return { key: q, label, selected: chosen === q, onPress: () => setQuality(q) };
  });
  return <ActionMenu visible={visible} title={t('multiplayer.quality.title')} onClose={onClose} actions={actions} />;
}
