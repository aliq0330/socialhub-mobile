import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { useLanguage, useT } from '@/core/i18n';
import { Chip } from '@/shared/components';

import type { EditorController } from '../../editor/controller';
import * as edit from '../../engine/edit';
import type { HomeDoc } from '../../engine/types';
import { FinishPicker } from './FinishPicker';
import { useLengths } from './lengths';
import { panelStyles } from './panelStyles';
import { Stepper } from './ui';

type What = 'plot' | 'ground' | 'edge' | 'top' | 'outside';

/** The plot around the house, and what the house wears outside. */
export function WorldPanel({ hands, doc }: { hands: EditorController; doc: HomeDoc }) {
  const t = useT();
  useLanguage();
  const len = useLengths();
  const [what, setWhat] = useState<What>('plot');
  const names: Record<What, string> = { plot: t('homes.world.plot'), ground: t('homes.world.ground'), outside: t('homes.world.outside'), edge: t('homes.world.edge'), top: t('homes.world.top') };
  const outside = doc.walls.find((w) => w.k === 'wall' && hands.plans[w.l]?.sides.some((s) => s.wall.id === w.id && s.room < 0));
  const side = outside && hands.plans[outside.l]!.sides.find((s) => s.wall.id === outside.id && s.room < 0);
  return (
    <View style={panelStyles.stack}>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={panelStyles.chips}>
          {(Object.keys(names) as What[]).map((k) => (
            <Chip key={k} label={names[k]} selected={k === what} onPress={() => setWhat(k)} />
          ))}
        </ScrollView>
      </View>
      {what === 'plot' ? (
        <>
          <Stepper label={t('homes.world.width')} text={len.metres(doc.plot.w)} onStep={(n) => hands.apply((d) => edit.setPlot(d, { w: d.plot.w + n }), 'plot')} />
          <Stepper label={t('homes.world.depth')} text={len.metres(doc.plot.d)} onStep={(n) => hands.apply((d) => edit.setPlot(d, { d: d.plot.d + n }), 'plot')} />
        </>
      ) : null}
      {what === 'ground' ? <FinishPicker purpose="outside" value={doc.plot.f} onChange={(f) => hands.apply((d) => edit.setPlot(d, { f }), 'ground')} /> : null}
      {what === 'outside' && outside && side ? <FinishPicker purpose="wall" value={side.a ? outside.fa : outside.fb} onChange={(f) => hands.apply((d, plans) => edit.paintOutside(d, plans, f), 'outside')} /> : null}
      {what === 'edge' ? <FinishPicker purpose="edge" value={doc.shell.edge} onChange={(f) => hands.apply((d) => ({ ...d, shell: { ...d.shell, edge: f } }), 'edge')} /> : null}
      {what === 'top' ? <FinishPicker purpose="roof" value={doc.shell.top} onChange={(f) => hands.apply((d) => ({ ...d, shell: { ...d.shell, top: f } }), 'top')} /> : null}
    </View>
  );
}
