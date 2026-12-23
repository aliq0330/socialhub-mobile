import { memo, useState } from 'react';

import { useT } from '@/core/i18n';
import { Segmented, Sheet, Text, Toggle } from '@/shared/components';

import type { EditorController } from '../../editor/controller';
import { GRIDS, type EditorState } from '../../editor/editorState';
import { useLengths } from './lengths';
import { GlassBar, GlassButton, Line } from './ui';

/** Which storey, from above or around, and how the view helps. */
function ViewControlsBase({ hands, state, levels }: { hands: EditorController; state: EditorState; levels: number }) {
  const t = useT();
  const len = useLengths();
  const [open, setOpen] = useState(false);
  return (
    <>
      <GlassBar vertical>
        <GlassButton icon="home" label={t('homes.view.whole')} on={state.whole} onPress={() => hands.goLevel(state.level, true)} />
        {Array.from({ length: levels }, (_, i) => levels - 1 - i).map((l) => (
          <GlassButton key={l} text={String(l + 1)} label={t('homes.view.level', { level: l + 1 })} on={!state.whole && state.level === l} onPress={() => hands.goLevel(l)} />
        ))}
      </GlassBar>
      <GlassBar vertical>
        <GlassButton icon={state.camera === 'top' ? 'cube' : 'plan'} label={state.camera === 'top' ? t('homes.view.orbit') : t('homes.view.top')} onPress={() => hands.setCamera(state.camera === 'top' ? 'orbit' : 'top')} />
        <GlassButton icon="target" label={t('homes.view.frame')} onPress={() => hands.frame()} />
        <GlassButton icon="sliders" label={t('homes.view.options')} onPress={() => setOpen(true)} />
      </GlassBar>
      <Sheet visible={open} title={t('homes.view.options')} dim={false} onClose={() => setOpen(false)}>
        <Text variant="captionStrong" tone="secondary">
          {t('homes.view.walls')}
        </Text>
        <Segmented<EditorState['walls']>
          value={state.walls}
          onChange={(walls) => hands.set({ walls })}
          options={[
            { value: 'up', label: t('homes.view.wallsUp') },
            { value: 'auto', label: t('homes.view.wallsAuto') },
            { value: 'down', label: t('homes.view.wallsDown') },
          ]}
        />
        <Text variant="captionStrong" tone="secondary">
          {t('homes.view.grid')}
        </Text>
        <Segmented value={String(state.grid)} onChange={(g) => hands.set({ grid: Number(g) })} options={GRIDS.map((g) => ({ value: String(g), label: g ? len.cm(g) : t('homes.view.free') }))} />
        <Line label={t('homes.view.measures')}>
          <Toggle value={state.measures} onValueChange={(measures) => hands.set({ measures })} accessibilityLabel={t('homes.view.measures')} />
        </Line>
      </Sheet>
    </>
  );
}
export const ViewControls = memo(ViewControlsBase);
