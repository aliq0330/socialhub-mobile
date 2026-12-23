import { View } from 'react-native';

import { formatNumber, useLanguage, useT } from '@/core/i18n';
import { Chip, Segmented, Text } from '@/shared/components';

import type { EditorController } from '../../editor/controller';
import { sizeOf } from '../../engine/catalog';
import * as edit from '../../engine/edit';
import { USES } from '../../engine/normalize';
import { OPENINGS, openingOf } from '../../engine/openings';
import type { HomeDoc, Stair } from '../../engine/types';
import { openingName, railName, roomName } from '../../names';
import { useLengths } from './lengths';
import { panelStyles } from './panelStyles';
import { Caption, Stepper, TileRow } from './ui';

const CM = 0.01;
const cm = (v: number, n: number, step: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, v + n * step)) * 1000) / 1000;
const RAILS = ['glass', 'bars', 'none'] as const;

/** Exact numbers of the chosen part: every value in steps of a centimetre, ten at once with a long press. */
export function DetailPanel({ hands, doc }: { hands: EditorController; doc: HomeDoc }) {
  const t = useT();
  useLanguage();
  const len = useLengths();
  const items = hands.chosenItems;
  const id = hands.state.choice.ids[0];
  const room = hands.chosenRoom;
  if (items.length) {
    const i = items[0]!;
    const [w, h, d] = sizeOf(i);
    return (
      <View style={panelStyles.stack}>
        <Text variant="caption" tone="secondary" style={panelStyles.inset}>
          {len.size(w, d, h)}
        </Text>
        <Stepper label={t('homes.detail.x')} text={len.metres(i.x)} onStep={(n) => hands.nudge(n * CM, 0)} />
        <Stepper label={t('homes.detail.z')} text={len.metres(i.z)} onStep={(n) => hands.nudge(0, n * CM)} />
        <Stepper label={t('homes.detail.y')} text={len.metres(i.y)} onStep={(n) => hands.nudge(0, 0, n * CM)} />
        <Stepper label={t('homes.detail.turn')} text={t('homes.measure.deg', { n: ((Math.round(i.r) % 360) + 360) % 360 })} onStep={(n) => hands.turn(n)} />
        <Stepper label={t('homes.detail.scale')} text={t('homes.measure.percent', { n: formatNumber(Math.round(i.s * 100)) })} onStep={(n) => hands.scale(i.s + n * 0.01)} />
      </View>
    );
  }
  if (room) {
    return (
      <View style={panelStyles.stack}>
        <Text variant="caption" tone="secondary" style={panelStyles.inset}>
          {len.area(room.area)}
        </Text>
        <Caption>{t('homes.detail.use')}</Caption>
        <TileRow>
          {USES.map((u) => (
            <Chip key={u} label={roomName(u)} selected={(room.info?.use ?? 'room') === u} onPress={() => hands.apply((d) => edit.setRoom(d, room, { use: u }))} />
          ))}
        </TileRow>
      </View>
    );
  }
  const part = id ? edit.findPart(doc, id) : null;
  if (!id || !part) return null;
  if (part.part === 'walls') {
    const w = doc.walls.find((v) => v.id === id)!;
    const L = Math.hypot(w.bx - w.ax, w.bz - w.az) || 1;
    const high = w.h || doc.levels[w.l]!;
    return (
      <View style={panelStyles.stack}>
        <Stepper
          label={t('homes.detail.length')}
          text={len.metres(L)}
          onStep={(n) => {
            const to = cm(L, n, CM, 0.3, 60);
            hands.apply((d) => edit.refit(edit.moveCorner(d, w.l, [w.bx, w.bz], [w.ax + ((w.bx - w.ax) / L) * to, w.az + ((w.bz - w.az) / L) * to])), 'length');
          }}
        />
        <Stepper label={t('homes.detail.thickness')} text={len.cm(w.t)} onStep={(n) => hands.apply((d) => edit.refit(edit.patch(d, 'walls', id, { t: cm(w.t, n, CM, 0.04, 0.6) })), 'thick')} />
        <Stepper label={t('homes.detail.height')} text={len.metres(high)} onStep={(n) => hands.apply((d) => edit.refit(edit.patch(d, 'walls', id, { h: cm(high, n, 0.05, 0.2, doc.levels[w.l]!) >= doc.levels[w.l]! - 0.001 ? 0 : cm(high, n, 0.05, 0.2, doc.levels[w.l]!) })), 'high')} />
      </View>
    );
  }
  if (part.part === 'openings') {
    const o = doc.openings.find((v) => v.id === id)!;
    const group = openingOf(o).group === 'window';
    return (
      <View style={panelStyles.stack}>
        <TileRow>
          {Object.keys(OPENINGS)
            .filter((k) => (OPENINGS[k]!.group === 'window') === group)
            .map((k) => (
              <Chip key={k} label={openingName(k)} selected={k === o.k} onPress={() => hands.apply((d) => edit.setOpening(d, id, { k, y: OPENINGS[k]!.y }))} />
            ))}
        </TileRow>
        <Stepper label={t('homes.detail.width')} text={len.metres(o.sw)} onStep={(n) => hands.apply((d) => edit.setOpening(d, id, { sw: o.sw + n * CM }), 'sw')} />
        <Stepper label={t('homes.detail.height')} text={len.metres(o.sh)} onStep={(n) => hands.apply((d) => edit.setOpening(d, id, { sh: o.sh + n * CM }), 'sh')} />
        {group ? <Stepper label={t('homes.detail.sill')} text={len.metres(o.y)} onStep={(n) => hands.apply((d) => edit.setOpening(d, id, { y: o.y + n * CM }), 'y')} /> : null}
        <Stepper label={t('homes.detail.along')} text={len.metres(o.at)} onStep={(n) => hands.apply((d) => edit.setOpening(d, id, { at: o.at + n * CM }), 'at')} />
      </View>
    );
  }
  const rails = (value: string | undefined, set: (r: (typeof RAILS)[number]) => void) => (
    <View style={panelStyles.inset}>
      <Segmented value={(value ?? 'none') as (typeof RAILS)[number]} onChange={set} accessibilityLabel={t('homes.detail.rail')} options={RAILS.map((r) => ({ value: r, label: railName(r) }))} />
    </View>
  );
  if (part.part === 'stairs') {
    const s = doc.stairs.find((v) => v.id === id)!;
    return (
      <View style={panelStyles.stack}>
        <Stepper label={t('homes.detail.width')} text={len.metres(s.w)} onStep={(n) => hands.patch('stairs', id, { w: cm(s.w, n, 0.05, 0.8, 2.4) }, 'w')} />
        <View style={panelStyles.inset}>
          <Segmented<Stair['k']>
            value={s.k}
            onChange={(k) => hands.patch('stairs', id, { k })}
            options={[
              { value: 'floating', label: t('homes.detail.floating') },
              { value: 'closed', label: t('homes.detail.closed') },
            ]}
          />
        </View>
        {rails(s.rail, (rail) => hands.patch('stairs', id, { rail }))}
      </View>
    );
  }
  if (part.part === 'areas') {
    const a = doc.areas.find((v) => v.id === id)!;
    const xs = a.pts.map((p) => p[0]);
    const zs = a.pts.map((p) => p[1]);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    /** Stretches the outline from its near corner. */
    const stretch = (kx: number, kz: number) => hands.apply((d) => edit.patch(d, 'areas', id, { pts: a.pts.map((p) => [Math.round((x0 + (p[0] - x0) * kx) * 1000) / 1000, Math.round((z0 + (p[1] - z0) * kz) * 1000) / 1000] as const) }), 'size');
    return (
      <View style={panelStyles.stack}>
        <Stepper label={t('homes.detail.width')} text={len.metres(x1 - x0)} onStep={(n) => stretch(cm(x1 - x0, n, 0.05, 0.5, 60) / (x1 - x0), 1)} />
        <Stepper label={t('homes.detail.depth')} text={len.metres(z1 - z0)} onStep={(n) => stretch(1, cm(z1 - z0, n, 0.05, 0.5, 60) / (z1 - z0))} />
        {a.l > 0 ? rails(a.rail, (rail) => hands.patch('areas', id, { rail })) : null}
      </View>
    );
  }
  if (part.part === 'roofs') {
    const r = doc.roofs.find((v) => v.id === id)!;
    return (
      <View style={panelStyles.stack}>
        <Stepper label={t('homes.build.pitch')} text={t('homes.measure.deg', { n: Math.round(r.p) })} onStep={(n) => hands.patch('roofs', id, { p: Math.min(60, Math.max(5, r.p + n)) }, 'p')} />
        <Stepper label={t('homes.build.over')} text={len.metres(r.o)} onStep={(n) => hands.patch('roofs', id, { o: cm(r.o, n, 0.05, 0, 1.5) }, 'o')} />
      </View>
    );
  }
  return null;
}

