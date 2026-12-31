import { memo, useMemo } from 'react';

import type { KitSpec } from '../useMatchKit';
import type { OptionsHandle } from '../useGameOptions';
import { FpsMeter } from './FpsMeter';
import { KeyEditor } from './KeyEditor';
import { SettingsScreen } from './SettingsScreen';
import type { SettingTabs } from './tabs';
import { useKitTabs, type KitTabsSpec } from './useKitTabs';

export type Open = 'settings' | 'keys' | null;

interface Props { spec: Pick<KitSpec<string>, 'id' | 'options' | 'is3d' | 'without' | 'keys' | 'meter'>; handle: OptionsHandle; open: Open; inline: boolean; extra?: SettingTabs; onOpen(open: Open): void }

/** What a game of the kit lays over itself: its settings, the editor of its keys, and the counter of a game without a 3D picture. */
export const KitSheet = memo(function KitSheet({ spec, handle, open, inline, extra, onOpen }: Props) {
  return (
    <>
      {(!spec.is3d || spec.meter) && handle.options.showFps ? <FpsMeter /> : null}
      {open === 'settings' ? <Settings spec={spec} handle={handle} open={open} inline={inline} extra={extra} onOpen={onOpen} /> : null}
      {open === 'keys' && spec.keys ? <KeyEditor gameId={spec.id} plan={spec.keys} options={handle.options} onSwap={(swap) => handle.set({ swap })} onClose={() => onOpen(null)} inline={inline} /> : null}
    </>
  );
});

function Settings({ spec, handle, inline, extra, onOpen }: Props) {
  const { options: own, is3d, without, keys } = spec;
  const tabs = useKitTabs(handle, useMemo<KitTabsSpec>(() => ({ own, is3d, without, extra, onArrange: keys ? () => onOpen('keys') : undefined }), [own, is3d, without, keys, extra, onOpen]));
  return <SettingsScreen visible inline={inline} tabs={tabs} onClose={() => onOpen(null)} onReset={handle.reset} />;
}
