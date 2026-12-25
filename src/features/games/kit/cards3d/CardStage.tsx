import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { HudStage } from '../HudStage';
import type { Point } from '../stage/frame';
import { Stage3D, type StageHandle, type StageScene } from '../stage/Stage3D';

import { SmallTags } from './ChairTag';
import { crowded, headroom } from './crowd';
import type { Card3 } from './places';
import { createCardTable, type CardTable } from './table';

/** The screen as the cards need it: its size and the strip my hand lies in. */
export interface Geo { w: number; h: number; strip: { top: number; high: number; /** Where it begins from the left, and its width: on a phone on its side it lies between my plate and the buttons. */ left: number; wide: number } }
export interface Anchor { at: Point; /** The name hangs over the point, or stands under it. */ side: 'over' | 'under'; node: ReactNode; /** Width of the name plate. */ wide?: number; /** Not a name: keeps its width. */ plain?: boolean }
export interface CardStageHandle { burst(x: number, z: number, color: string, strong?: boolean): void; finale(): void }

const WIDE = 104;

interface Props {
  ref?: Ref<CardStageHandle>;
  options: Parameters<typeof Stage3D>[0]['options'];
  style: { room: string; table: string; face: string; back: string };
  view: string;
  motion: boolean;
  /** Seconds a card flies. */
  time: number;
  label: string;
  frame: { corners: readonly Point[]; target: Point };
  /** Every card and where it is: called again whenever it or the screen changes (keep it with `useCallback`). */
  cards: (geo: Geo) => readonly Card3[];
  /** How tall the strip of my hand is; 0 = none. */
  hand: number;
  handLabel?: string;
  chairs?: Readonly<Record<string, Anchor>>;
  onTap(key: string): void;
  onTable?(x: number, z: number): void;
  onCarry?(key: string, x: number, y: number, geo: Geo): void;
  onDrop(key: string, at: { x: number; y: number; out: boolean; world: { x: number; z: number } | null }, geo: Geo): void;
  onLand?(strength: number, key: string): void;
  top: ReactNode;
  /** Between the table and my hand; under my hand. */
  over?: ReactNode;
  under?: ReactNode;
  /** A question or a result over the table: the camera stays where it is. */
  card?: ReactNode;
  children?: ReactNode;
  /** How high the darkening behind the lowest bar goes. */
  shade?: number;
  most?: number;
  radius?: number;
  /** A phone on its side: my plate (`under`) to the left of my hand, the buttons (`over`) to the right, one above the other; `top` lies in the left corner and takes no height. */
  wide?: boolean;
  /** The card may cover my hand. */
  cardLow?: boolean;
}
/** Widths beside my hand on a phone on its side. */
const [PLATE, BUTTONS] = [206, 168];

/** A 3D card table with everything around it: the bars, the names at the chairs, my hand (docs/CARD-GAMES.md). The game only says where cards are. */
export function CardStage({ ref, options, style, view, motion, time, label, frame, cards, hand, handLabel, chairs, onTap, onTable, onCarry, onDrop, onLand, top, over, under, card, children, shade, most, radius, wide = false, cardLow }: Props) {
  const insets = useSafeAreaInsets();
  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<CardTable | null>(null);
  const [live, setLive] = useState(0);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [pads, setPads] = useState({ top: 150, bottom: 250 });
  const [low, setLow] = useState(0);
  const [places, setPlaces] = useState<Readonly<Record<string, { x: number; y: number }>> | null>(null);
  const first = useRef(true);
  const [left, right] = wide ? [insets.left + PLATE, insets.right + BUTTONS] : [0, 0];
  const geo = useMemo<Geo>(() => ({ w: size.w, h: size.h, strip: { top: size.h - low - hand, high: hand, left, wide: size.w - left - right } }), [size, low, hand, left, right]);

  const acts = useRef({ onTap, onTable, onCarry, onDrop, onLand, geo });
  acts.current = { onTap, onTable, onCarry, onDrop, onLand, geo };
  const shape = `${style.room}|${style.table}|${style.face}|${style.back}|${motion}`;
  const build = useCallback((renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [room, table, face, back] = shape.split('|') as [string, string, string, string];
    return createCardTable(renderer, quality, { room, table, face, back, motion, most, radius }, {
      tap: (key) => acts.current.onTap(key),
      table: (x, z) => acts.current.onTable?.(x, z),
      carry: (key, x, y) => acts.current.onCarry?.(key, x, y, acts.current.geo),
      drop: (key, at) => acts.current.onDrop(key, at, acts.current.geo),
      land: (strength, key) => acts.current.onLand?.(strength, key),
      anchors: setPlaces,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `most` and `radius` belong to the game and never change
  }, [shape, motion]);

  useImperativeHandle(ref, () => ({
    burst: (x, z, color, strong) => { scene.current?.burst(x, z, color, strong); stage.current?.wake(); },
    finale: () => { scene.current?.finale(); stage.current?.wake(); },
  }), []);

  useEffect(() => { scene.current?.pad(pads.top + headroom(size.h), pads.bottom); stage.current?.wake(); }, [live, pads, size.h]);
  useEffect(() => { scene.current?.frame(frame.corners, frame.target); stage.current?.wake(); }, [live, frame]);
  useEffect(() => { scene.current?.view(view); stage.current?.wake(); }, [live, view]);
  const spots = JSON.stringify(Object.fromEntries(Object.entries(chairs ?? {}).map(([k, a]) => [k, a.at])));
  useEffect(() => { scene.current?.anchor(JSON.parse(spots) as Record<string, Point>); stage.current?.wake(); }, [live, spots]);
  useEffect(() => {
    if (live === 0 || geo.w === 0 || low === 0) return;
    scene.current?.show(cards(geo), { time, fresh: first.current });
    first.current = false;
    stage.current?.wake();
  }, [live, cards, geo, time, low]);

  const small = crowded(Object.entries(chairs ?? {}).flatMap(([k, a]) => (places?.[k] && !a.plain ? [{ ...places[k], wide: a.wide ?? WIDE, side: a.side }] : [])), size.w);

  return (
    <View style={{ flex: 1 }} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setSize((s) => (s.w === width && s.h === height ? s : { w: width, h: height })); }}>
      <HudStage
        shade={shade} card={card} cardLow={cardLow}
        onPads={(a, b) => { const over = wide ? 38 : a; setPads((p) => (p.top === over && p.bottom === b ? p : { top: over, bottom: b })); }}
        stage={<Stage3D key={shape} ref={stage} build={build} options={options} label={label} onReady={(s) => { scene.current = s as CardTable; first.current = true; setLive((n) => n + 1); }} />}
        top={top}
        bottom={(
          <View pointerEvents="box-none">
            {wide ? null : over}
            {hand > 0 ? <View style={{ height: hand }} pointerEvents="none" accessible accessibilityLabel={handLabel} /> : null}
            <View pointerEvents="box-none" onLayout={(e) => setLow(Math.round(e.nativeEvent.layout.height))}>{wide ? <View style={{ height: Math.max(8, insets.bottom - 6) }} /> : under}</View>
          </View>
        )}
      >
        <SmallTags.Provider value={small}>
          {size.w > 0 && places ? Object.entries(chairs ?? {}).map(([k, a]) => {
            const p = places[k];
            if (!p) return null;
            const wide = small && !a.plain ? 66 : a.wide ?? WIDE;
            const left = Math.max(4, Math.min(size.w - wide - 4, p.x - wide / 2));
            return <View key={k} pointerEvents="box-none" style={{ position: 'absolute', left, width: wide, alignItems: 'center', ...(a.side === 'over' ? { bottom: size.h - p.y } : { top: p.y }) }}>{a.node}</View>;
          }) : null}
        </SmallTags.Provider>
        {wide ? (
          <>
            <View pointerEvents="box-none" style={{ position: 'absolute', left: insets.left, bottom: insets.bottom, width: PLATE }}>{under}</View>
            <View pointerEvents="box-none" style={{ position: 'absolute', right: insets.right + 8, bottom: insets.bottom + 8, width: BUTTONS - 16 }}>{over}</View>
          </>
        ) : null}
        {children}
      </HudStage>
    </View>
  );
}
