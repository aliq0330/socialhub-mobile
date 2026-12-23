import { memo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { useLanguage, useT } from '@/core/i18n';
import { Button, Chip, type IconName } from '@/shared/components';

import type { EditorController } from '../../editor/controller';
import type { EditorState } from '../../editor/editorState';
import * as edit from '../../engine/edit';
import { USES } from '../../engine/normalize';
import { OPENINGS } from '../../engine/openings';
import { LIMITS, type AreaKind, type HomeDoc, type RoofKind, type RoomUse, type WallKind } from '../../engine/types';
import { areaName, openingName, roofName, roomName, wallName } from '../../names';
import { OpeningArt } from '../OpeningArt';
import { useLengths } from './lengths';
import { panelStyles } from './panelStyles';
import { Stepper, Tile, TileRow } from './ui';

const PARTS = ['rooms', 'walls', 'doors', 'windows', 'stairs', 'levels', 'roof', 'garden'] as const;
type BuildPart = (typeof PARTS)[number];

const WALLS: Record<WallKind, IconName> = { wall: 'brick', glass: 'window', low: 'brick', fence: 'fence', rail: 'fence', hedge: 'tree' };
const AREAS: Record<AreaKind, IconName> = { terrace: 'layers', path: 'walk', pool: 'pool', lawn: 'tree', bed: 'leaf-outline', drive: 'car' };
const ROOFS: readonly (RoofKind | 'flat')[] = ['flat', 'gable', 'hip', 'shed', 'pyramid'];
const ROOMS: Record<RoomUse, IconName> = { room: 'plan', living: 'sofa', kitchen: 'restaurant-outline', dining: 'cafe', bedroom: 'bed-outline', bathroom: 'waves', office: 'laptop-outline', gaming: 'gamepad', cinema: 'cinema', kids: 'balloon-outline', hall: 'door', garage: 'car', gym: 'barbell-outline', storage: 'cube', laundry: 'water-outline' };

const keysOf = <T extends object>(o: T) => Object.keys(o) as (keyof T & string)[];

/** Everything a house is made of: rooms, walls, doors, windows, stairs, storeys, roof, terraces, pool. */
function BuildPanelBase({ hands, state, doc }: { hands: EditorController; state: EditorState; doc: HomeDoc }) {
  const t = useT();
  useLanguage();
  const len = useLengths();
  const [part, setPart] = useState<BuildPart>('rooms');
  const tool = state.tool;
  const openings = (door: boolean) => keysOf(OPENINGS).filter((k) => (OPENINGS[k]!.group === 'window') !== door);
  const names: Record<BuildPart, string> = { rooms: t('homes.build.rooms'), walls: t('homes.build.walls'), doors: t('homes.build.doors'), windows: t('homes.build.windows'), stairs: t('homes.build.stairs'), levels: t('homes.build.levels'), roof: t('homes.build.roof'), garden: t('homes.build.garden') };
  const roof = doc.roofs[0];
  const l = state.level;
  return (
    <View style={panelStyles.stack}>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={panelStyles.chips}>
          {PARTS.map((p) => (
            <Chip key={p} label={names[p]} selected={p === part} onPress={() => setPart(p)} />
          ))}
        </ScrollView>
      </View>
      {part === 'rooms' ? (
        <TileRow>
          {USES.map((use) => (
            <Tile key={use} label={roomName(use)} icon={ROOMS[use]} on={tool?.t === 'room' && tool.use === use} onPress={() => hands.setTool({ t: 'room', use })} />
          ))}
        </TileRow>
      ) : null}
      {part === 'walls' ? (
        <TileRow>
          {keysOf(WALLS).map((k) => (
            <Tile key={k} label={wallName(k)} icon={WALLS[k]} on={tool?.t === 'wall' && tool.k === k} onPress={() => hands.setTool({ t: 'wall', k })} />
          ))}
        </TileRow>
      ) : null}
      {part === 'doors' || part === 'windows' ? (
        <TileRow>
          {openings(part === 'doors').map((k) => (
            <Tile key={k} label={openingName(k)} on={tool?.t === 'opening' && tool.k === k} onPress={() => hands.setTool({ t: 'opening', k })}>
              <OpeningArt k={k} size={62} />
            </Tile>
          ))}
        </TileRow>
      ) : null}
      {part === 'stairs' ? (
        <TileRow>
          <Tile label={t('homes.build.addStairs')} icon="stairs" on={tool?.t === 'stair'} onPress={() => (l < doc.levels.length - 1 ? hands.setTool({ t: 'stair' }) : hands.onNotice?.('needs_level'))} />
        </TileRow>
      ) : null}
      {part === 'levels' ? (
        <>
          <Stepper label={t('homes.build.height', { level: l + 1 })} text={len.metres(doc.levels[l]!)} onStep={(n) => hands.apply((d) => ({ ...d, levels: d.levels.map((h, i) => (i === l ? Math.round(Math.min(LIMITS.levelMax, Math.max(LIMITS.levelMin, h + n * 0.05)) * 100) / 100 : h)) }), 'height')} />
          <Stepper label={t('homes.build.base')} text={len.metres(doc.base)} onStep={(n) => hands.apply((d) => ({ ...d, base: Math.round(Math.min(LIMITS.baseMax, Math.max(0, d.base + n * 0.05)) * 100) / 100 }), 'base')} />
          <View style={panelStyles.buttons}>
            <Button
              compact
              flex
              icon="plus"
              variant="secondary"
              label={t('homes.build.addLevel')}
              disabled={doc.levels.length >= LIMITS.levels}
              onPress={() => {
                hands.apply((d) => edit.addLevel(d, 2.8, true));
                hands.goLevel(hands.doc.levels.length - 1);
              }}
            />
            <Button
              compact
              flex
              icon="trash"
              variant="danger"
              label={t('homes.build.removeLevel')}
              disabled={doc.levels.length < 2}
              onPress={() => {
                hands.apply((d) => edit.removeLevel(d, l));
                hands.goLevel(Math.min(l, hands.doc.levels.length - 1));
              }}
            />
          </View>
        </>
      ) : null}
      {part === 'roof' ? (
        <>
          <TileRow>
            {ROOFS.map((k) => (
              <Tile
                key={k}
                label={roofName(k)}
                icon={k === 'flat' ? 'layers' : 'roof'}
                on={(roof?.k ?? 'flat') === k}
                onPress={() => {
                  hands.apply((d) => edit.autoRoof(d, k, d.roofs[0]?.f ?? { s: 'slateroof', c: '#ffffff' }, d.roofs[0]?.p, d.roofs[0]?.o)); // i18n-ignore: a finish and its colour
                  hands.goLevel(hands.state.level, true);
                }}
              />
            ))}
          </TileRow>
          {roof ? (
            <>
              <Stepper label={t('homes.build.pitch')} text={t('homes.measure.deg', { n: Math.round(roof.p) })} onStep={(n) => hands.apply((d) => ({ ...d, roofs: d.roofs.map((r) => ({ ...r, p: Math.min(60, Math.max(5, r.p + n)) })) }), 'roof')} />
              <Stepper label={t('homes.build.over')} text={len.metres(roof.o)} onStep={(n) => hands.apply((d) => ({ ...d, roofs: d.roofs.map((r) => ({ ...r, o: Math.round(Math.min(1.5, Math.max(0, r.o + n * 0.05)) * 100) / 100 })) }), 'roof')} />
            </>
          ) : (
            <Stepper label={t('homes.build.over')} text={len.metres(doc.shell.over)} onStep={(n) => hands.apply((d) => ({ ...d, shell: { ...d.shell, over: Math.round(Math.min(2, Math.max(0, d.shell.over + n * 0.05)) * 100) / 100 } }), 'roof')} />
          )}
        </>
      ) : null}
      {part === 'garden' ? (
        <TileRow>
          {keysOf(AREAS).map((k) => (
            <Tile key={k} label={areaName(k)} icon={AREAS[k]} on={tool?.t === 'area' && tool.k === k} onPress={() => hands.setTool({ t: 'area', k })} />
          ))}
        </TileRow>
      ) : null}
    </View>
  );
}
export const BuildPanel = memo(BuildPanelBase);
