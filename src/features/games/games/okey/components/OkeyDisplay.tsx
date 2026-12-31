import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { rackMetrics } from '../client/rackModel.ts';
import { arrangeAuto } from '../engine/assist.ts';
import { makeConfig } from '../engine/config.ts';
import { newGame } from '../engine/game.ts';
import { isFalseOkey, isWild, seededRng } from '../engine/tiles.ts';
import { viewFor } from '../engine/view.ts';
import { OkeyTile, TileBack } from './OkeyTile.tsx';
import { RackView } from './RackView.tsx';
import { OkeySkinProvider } from './skin.ts';
import { TableCloth } from './TableCloth.tsx';

const nothing = () => undefined;

/** The okey table with a dealt hand, to look at (the fitting room of its store): the tiles, the rack and the cloth I wear or try on. Nothing can be touched. */
export function OkeyDisplay() {
  return <OkeySkinProvider><Display /></OkeySkinProvider>;
}

function Display() {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const { view, rack, large } = useMemo(() => {
    const v = viewFor(newGame(makeConfig('classic'), seededRng(11), 0), 0);
    const plain = v.hand.filter((id) => !isWild(id, v.okey) && !isFalseOkey(id));
    return { view: v, rack: arrangeAuto(v.hand, v.okey, v.config.mode), large: plain.slice(0, 4) };
  }, []);
  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {box ? <Table w={box.w} h={box.h} view={view} rack={rack} large={large} /> : null}
    </View>
  );
}

/** Four large tiles and a pile on the cloth, the whole hand on the rack under them: a good is seen large and in its place. */
function Table({ w, h, view, rack, large }: { w: number; h: number; view: ReturnType<typeof viewFor>; rack: ReturnType<typeof arrangeAuto>; large: readonly number[] }) {
  const m = rackMetrics(Math.min(w - 16, h * 1.7), h * 0.34);
  const tw = Math.min(w * 0.145, h * 0.2);
  const tile = { w: Math.round(tw), h: Math.round(tw * 1.36) };
  const free = h - m.rackH;
  const y = Math.round(free * 0.52 - tile.h / 2);
  return (
    <>
      <TableCloth layout={{ width: w, height: h, cloth: { x: 12, y: 12, w: w - 24, h }, grid: null, pile: { x: w / 2, y, w: 0, h: tile.h } }} />
      <View style={[styles.row, { top: y, gap: Math.round(tw * 0.18) }]}>
        {large.map((id) => <OkeyTile key={id} id={id} okey={view.okey} box={tile} />)}
        <TileBack box={tile} />
      </View>
      <View style={{ position: 'absolute', left: (w - m.rackW) / 2, top: free - 10 }}>
        <RackView rack={rack} okey={view.okey} metrics={m} below={12} selected={null} canThrow={false} throwAt={{ x: 0, y: 0 }} onSelect={nothing} onRack={nothing} onThrow={nothing} onBlocked={nothing} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  row: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center' },
});
