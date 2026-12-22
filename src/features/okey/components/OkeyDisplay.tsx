import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { SceneFrame, SceneModel } from '../render3d/scene.ts';
import { makeConfig } from '../engine/config.ts';
import { seededRng } from '../engine/tiles.ts';
import { viewFor } from '../engine/view.ts';
import { newGame } from '../engine/game.ts';
import { arrangeAuto } from '../engine/assist.ts';
import { OkeySkinProvider, useOkeySkin } from './skin.ts';
import { Table3D } from './Table3D.tsx';

/** The 3D okey table with a dealt hand, to look at (the fitting room of its store): the tiles, the rack and the cloth I wear or try on. Nothing can be touched. */
export function OkeyDisplay({ onFailed }: { onFailed: () => void }) {
  return <OkeySkinProvider><Display onFailed={onFailed} /></OkeySkinProvider>;
}

function Display({ onFailed }: { onFailed: () => void }) {
  const skin = useOkeySkin();
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const model = useMemo<SceneModel>(() => {
    const view = viewFor(newGame(makeConfig('classic'), seededRng(11), 0), 0);
    return { view, rack: arrangeAuto(view.hand, view.okey, view.config.mode), selected: null, hidden: null, islek: undefined, aims: [] };
  }, []);
  const frame = useMemo<SceneFrame | null>(() => {
    if (!box) return null;
    const w = Math.min(box.w - 16, box.h * 1.7);
    const h = w * 0.235;
    return { width: box.w, height: box.h, bandTop: box.h * 0.1, bandBottom: box.h - h - 26, rack: { x: (box.w - w) / 2, y: box.h - h - 14, w, h } };
  }, [box]);
  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {frame ? <Table3D key={skin.key} model={model} frame={frame} onHits={() => {}} onFailed={onFailed} /> : null}
    </View>
  );
}
