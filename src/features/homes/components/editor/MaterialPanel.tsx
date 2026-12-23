import { memo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { useLanguage, useT } from '@/core/i18n';
import { Chip, Text, Toggle } from '@/shared/components';

import type { EditorController } from '../../editor/controller';
import type { EditorState } from '../../editor/editorState';
import { finishOf, PIECES } from '../../engine/catalog';
import * as edit from '../../engine/edit';
import { FINISHES, type Purpose } from '../../engine/finishes';
import type { Finish, HomeDoc } from '../../engine/types';
import { slotName } from '../../names';
import { FinishPicker } from './FinishPicker';
import { panelStyles } from './panelStyles';
import { Line } from './ui';

/** One part of the chosen thing that can wear another surface. */
interface Target {
  key: string;
  label: string;
  purpose: Purpose;
  value: Finish;
  art?: boolean;
  set(f: Finish): void;
}

function useTargets(hands: EditorController, doc: HomeDoc): Target[] {
  const t = useT();
  const items = hands.chosenItems;
  if (items.length) {
    const lead = items[0]!;
    const ids = items.map((i) => i.id);
    const piece = PIECES[lead.k]!;
    if (piece.pics) return [];
    return Object.keys(piece.slots)
      .filter((s) => ['solid', 'glass'].includes(FINISHES[finishOf(lead, s).s]?.kind ?? 'solid'))
      .map((s) => {
        const value = finishOf(lead, s);
        return { key: s, label: slotName(s), purpose: 'item' as const, value, art: /^art\d/.test(value.s), set: (f) => hands.apply((d) => edit.setItemFinish(d, ids, s, f), 'finish') };
      });
  }
  const room = hands.chosenRoom;
  if (room) {
    const wall = hands.plans[room.level]!.sides.find((s) => hands.plans[room.level]!.rooms[s.room] === room && s.wall.k === 'wall');
    const out: Target[] = [
      { key: 'floor', label: t('homes.material.floor'), purpose: 'floor', value: room.info?.floor ?? { s: 'oak', c: '#ffffff' }, set: (f) => hands.apply((d) => edit.setRoom(d, room, { floor: f }), 'floor') },
      { key: 'ceil', label: t('homes.material.ceiling'), purpose: 'ceiling', value: room.info?.ceil ?? { s: 'paint', c: '#ffffff' }, set: (f) => hands.apply((d) => edit.setRoom(d, room, { ceil: f }), 'ceil') },
    ];
    if (wall) out.unshift({ key: 'walls', label: t('homes.material.walls'), purpose: 'wall', value: wall.a ? wall.wall.fa : wall.wall.fb, set: (f) => hands.apply((d, plans) => edit.paintRoom(d, plans[room.level]!, plans[room.level]!.rooms.find((r) => r.no === room.no) ?? room, f), 'walls') });
    return out;
  }
  const id = hands.state.choice.ids[0];
  const part = id ? edit.findPart(doc, id) : null;
  if (!id || !part) return [];
  if (part.part === 'walls') {
    const w = doc.walls.find((v) => v.id === id)!;
    if (w.k !== 'wall') return [{ key: 'f', label: t('homes.material.surface'), purpose: 'wall', value: w.fa, set: (f) => hands.patch('walls', id, { fa: f, fb: f }, 'fa') }];
    return [
      { key: 'fa', label: t('homes.material.sideA'), purpose: 'wall', value: w.fa, set: (f) => hands.patch('walls', id, { fa: f }, 'fa') },
      { key: 'fb', label: t('homes.material.sideB'), purpose: 'wall', value: w.fb, set: (f) => hands.patch('walls', id, { fb: f }, 'fb') },
    ];
  }
  const f = (part.value as unknown as { f: Finish }).f;
  if (part.part === 'roofs') return [{ key: 'f', label: t('homes.material.roof'), purpose: 'roof', value: f, set: (v) => hands.apply((d) => ({ ...d, roofs: d.roofs.map((r) => ({ ...r, f: v })) }), 'roof') }];
  if (part.part === 'openings') return [{ key: 'f', label: t('homes.material.frame'), purpose: 'item', value: f, set: (v) => hands.apply((d) => edit.setOpening(d, id, { f: v }), 'f') }];
  return [{ key: 'f', label: t('homes.material.surface'), purpose: part.part === 'areas' ? 'outside' : 'floor', value: f, set: (v) => hands.patch(part.part, id, { f: v }, 'f') }];
}

/** What a brush for these surfaces starts with. */
const FIRST: Partial<Record<Purpose, Finish>> = { wall: { s: 'paint', c: '#f6f1e7' }, floor: { s: 'herringbone', c: '#ffffff' }, outside: { s: 'grass', c: '#ffffff' }, roof: { s: 'clayroof', c: '#ffffff' }, item: { s: 'linen', c: '#e9e2d6' } }; // i18n-ignore: finishes and colours

/** Surfaces and colours: of the chosen thing, or as a brush for whatever is tapped. */
function MaterialPanelBase({ hands, state, doc }: { hands: EditorController; state: EditorState; doc: HomeDoc }) {
  const t = useT();
  useLanguage();
  const targets = useTargets(hands, doc);
  const [part, setPart] = useState('');
  const [brushFor, setBrushFor] = useState<Purpose>('wall');
  const [last, setLast] = useState<Finish>(FIRST.wall!);
  const at = targets.find((x) => x.key === part) ?? targets[0];
  if (at) {
    return (
      <View style={panelStyles.stack}>
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={panelStyles.chips}>
            {targets.map((x) => (
              <Chip key={x.key} label={x.label} selected={x === at} onPress={() => setPart(x.key)} />
            ))}
          </ScrollView>
        </View>
        <FinishPicker key={at.key} purpose={at.purpose} value={at.value} art={at.art} onChange={at.set} />
      </View>
    );
  }
  if (state.choice.ids.length) {
    return (
      <View style={[panelStyles.stack, panelStyles.inset]}>
        <Text tone="secondary">{t('homes.material.fixed')}</Text>
      </View>
    );
  }
  const brush = state.tool?.t === 'paint' ? state.tool : null;
  const wide = brush?.wide ?? true;
  const use = (f: Finish, w = wide) => {
    setLast(f);
    hands.setTool({ t: 'paint', f, wide: w });
  };
  const names: Partial<Record<Purpose, string>> = { wall: t('homes.material.walls'), floor: t('homes.material.floor'), outside: t('homes.material.ground'), roof: t('homes.material.roof'), item: t('homes.material.things') };
  return (
    <View style={panelStyles.stack}>
      <Text variant="caption" tone="secondary" style={panelStyles.inset}>
        {brush ? t('homes.material.brushOn') : t('homes.material.brushHint')}
      </Text>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={panelStyles.chips}>
          {(Object.keys(names) as Purpose[]).map((p) => (
            <Chip key={p} label={names[p]!} selected={p === brushFor} onPress={() => {
                setBrushFor(p);
                if (FIRST[p]) use(FIRST[p]!);
              }} />
          ))}
        </ScrollView>
      </View>
      <FinishPicker key={brushFor} purpose={brushFor} value={brush?.f ?? last} onChange={(f) => use(f)} />
      {brushFor === 'wall' ? (
        <Line label={t('homes.material.wholeRoom')}>
          <Toggle value={wide} onValueChange={(v) => use(brush?.f ?? last, v)} accessibilityLabel={t('homes.material.wholeRoom')} />
        </Line>
      ) : null}
    </View>
  );
}
export const MaterialPanel = memo(MaterialPanelBase);
