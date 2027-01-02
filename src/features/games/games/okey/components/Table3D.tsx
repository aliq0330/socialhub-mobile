import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type * as THREE from 'three';

import type { GameOptions } from '../../../kit/options';
import { Stage3D, type StageHandle, type StageScene } from '../../../kit/stage/Stage3D';
import type { Tile3 } from '../client/model3d.ts';
import type { Cam, Table3 } from '../client/view3d.ts';
import { createOkeyScene, type OkeyScene } from '../render3d/scene';
import { MELD_OWNER, TILE, TILE_INK } from './art.ts';
import { useOkeySkin } from './skin.ts';

interface Props {
  table: Table3;
  field: Parameters<OkeyScene['table']>[1];
  tiles: readonly Tile3[];
  cam: Cam;
  /** The racks of the others stand at the table (not on my turn). */
  racks: boolean;
  /** A new hand began: everything is simply there. */
  hand: number;
  options: GameOptions;
  motion: boolean;
  label: string;
  onReady: () => void;
  onFail: () => void;
}

/** The picture of the 3D table (docs/OKEY-TABLE.md, section 8). It only shows; fingers belong to what `TableView` lays over it. */
export function Table3D({ table, field, tiles, cam, racks, hand, options, motion, label, onReady, onFail }: Props) {
  const skin = useOkeySkin();
  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<OkeyScene | null>(null);
  const [live, setLive] = useState(0);
  const build = useCallback((renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> =>
    createOkeyScene(renderer, quality, { theme: skin.theme, rack: skin.rack, tile: skin.tile, back: skin.back, inks: TILE_INK, gold: TILE.gold[1], owners: MELD_OWNER }, motion), [skin, motion]);
  const shown = useRef<{ live: number; table: Table3 | null; hand: number }>({ live: 0, table: null, hand: -1 });
  useEffect(() => {
    const s = scene.current;
    if (live === 0 || !s) return;
    const was = shown.current;
    const anew = was.live !== live || was.table !== table;
    if (anew) s.table(table, field);
    s.aim(cam, racks, anew);
    s.tiles(tiles, anew || was.hand !== hand);
    shown.current = { live, table, hand };
    stage.current?.wake();
  }, [live, table, field, tiles, cam, racks, hand]);
  const key = useMemo(() => `${skin.theme.cloth.join()}|${skin.rack.body.join()}|${skin.tile.face}|${skin.back.join()}|${motion}`, [skin, motion]);
  return <Stage3D key={key} ref={stage} build={build} options={options} smoothest={2} label={label} onFail={onFail} onReady={(s) => { scene.current = s as OkeyScene; setLive((n) => n + 1); onReady(); }} />;
}
