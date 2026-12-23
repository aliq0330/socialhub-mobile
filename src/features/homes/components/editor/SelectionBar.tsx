import { memo } from 'react';
import { ScrollView, View } from 'react-native';

import { useLanguage, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { GlassSurface, IconButton, Text } from '@/shared/components';

import type { EditorController } from '../../editor/controller';
import type { EditorState } from '../../editor/editorState';
import { isOn, PIECES } from '../../engine/catalog';
import * as edit from '../../engine/edit';
import type { HomeDoc } from '../../engine/types';
import { actName, areaName, openingName, pieceName, roofName, roomName, wallName } from '../../names';
import { GlassButton } from './ui';

const createStyles = (t: Theme) => ({
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingLeft: 16, paddingRight: 6, paddingTop: 6 },
  name: { flex: 1, minWidth: 0, fontWeight: '700' as const },
  row: { gap: 2, paddingHorizontal: 6, paddingBottom: 6 },
  small: { color: t.colors.textSecondary },
});

export function chosenName(hands: EditorController, doc: HomeDoc, t: ReturnType<typeof useT>): string {
  const items = hands.chosenItems;
  if (items.length > 1) return t('homes.editor.chosen', { count: items.length });
  if (items[0]) return pieceName(items[0].k);
  const room = hands.chosenRoom;
  if (room) return roomName(room.info?.use ?? 'room');
  const id = hands.state.choice.ids[0];
  const part = id ? edit.findPart(doc, id) : null;
  const k = (part?.value as { k?: string } | undefined)?.k ?? '';
  switch (part?.part) {
    case 'walls':
      return wallName(k);
    case 'openings':
      return openingName(k);
    case 'areas':
      return areaName(k);
    case 'roofs':
      return roofName(k);
    case 'stairs':
      return t('homes.build.stairs');
    default:
      return '';
  }
}

/** What can be done with the chosen thing, just above the toolbar. */
function SelectionBarBase({ hands, state, doc, details, onDetails }: { hands: EditorController; state: EditorState; doc: HomeDoc; details: boolean; onDetails: () => void }) {
  const t = useT();
  useLanguage();
  const styles = useStyles(createStyles);
  const items = hands.chosenItems;
  const id = state.choice.ids[0];
  const part = id ? (edit.findPart(doc, id)?.part ?? null) : null;
  if (!part && !state.choice.room) return null;
  const lead = items[0];
  const act = lead && PIECES[lead.k]!.act;
  const on = lead ? isOn(lead) : false;
  const material = () => hands.set({ panel: state.panel === 'material' ? null : 'material' });
  return (
    <GlassSurface role="bar" radius={24} floating>
      <View style={styles.head}>
        <Text variant="bodyStrong" numberOfLines={1} style={styles.name}>
          {chosenName(hands, doc, t)}
        </Text>
        <IconButton icon="close" variant="ghost" size={36} label={t('homes.editor.done')} onPress={() => hands.set({ choice: { ids: [], room: null }, many: false })} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {items.length ? (
          <>
            <GlassButton icon="turn-left" label={t('homes.editor.turnLeft')} onPress={() => hands.turn(45)} onLongPress={() => hands.turn(90)} />
            <GlassButton icon="turn-right" label={t('homes.editor.turnRight')} onPress={() => hands.turn(-45)} onLongPress={() => hands.turn(-90)} />
            <GlassButton icon="remove-circle" label={t('homes.editor.smaller')} onPress={() => hands.scale(lead!.s - 0.05)} />
            <GlassButton icon="add-circle" label={t('homes.editor.bigger')} onPress={() => hands.scale(lead!.s + 0.05)} />
            <GlassButton icon="copy" label={t('homes.editor.copy')} onPress={() => hands.copy()} />
            <GlassButton icon="select" label={t('homes.editor.many')} on={state.many} onPress={() => hands.set({ many: !state.many })} />
          </>
        ) : null}
        {act ? <GlassButton icon={act === 'light' ? 'bulb' : 'power'} label={actName(act, !on)} on={on} onPress={() => hands.apply((d) => ({ ...d, items: d.items.map((i) => (state.choice.ids.includes(i.id) && PIECES[i.k]!.act ? { ...i, on: !on } : i)) }))} /> : null}
        {part === 'stairs' ? <GlassButton icon="turn-right" label={t('homes.editor.turnRight')} onPress={() => hands.turn(-90)} /> : null}
        {part === 'openings' ? <GlassButton icon="flip" label={t('homes.editor.flip')} onPress={() => hands.turn(90)} /> : null}
        <GlassButton icon="palette" label={t('homes.editor.material')} on={state.panel === 'material'} onPress={material} />
        <GlassButton icon="sliders" label={t('homes.editor.details')} on={details} onPress={onDetails} />
        {part ? <GlassButton icon="trash" danger label={t('homes.editor.delete')} onPress={() => hands.remove()} /> : null}
      </ScrollView>
    </GlassSurface>
  );
}
export const SelectionBar = memo(SelectionBarBase);
