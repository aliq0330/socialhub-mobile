import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { RACK_SLOTS, arrangeAuto, arrangePairs, arrangeStraight, countPairs, countStraight, isRackOf, rackOf, type Rack } from '../engine/assist.ts';
import type { PlayerView } from '../engine/view.ts';
import type { AssistKind } from '../room/protocol.ts';
import type { AssistResult } from './table.ts';

const KEY = 'okey:rack:v1';
/** The rack of the running hand, also across a closed screen; only one match is played at a time. */
let kept: { key: string; rack: Rack } | null = null;

/**
 * My tiles as I put them on my rack. How they lie is nobody's business but mine: it stays on this phone (`matchKey`: the match), and a new hand starts
 * sorted. The helper of an assisted table counts and arranges here too, from the tiles I can see anyway.
 */
export function useRack(matchKey: string, view: PlayerView): { rack: Rack; setRack(slots: Rack): void; assist(kind: AssistKind): void; result: AssistResult | null } {
  const key = `${matchKey}:${view.handNo}`;
  const [own, setOwn] = useState<{ key: string; rack: Rack } | null>(() => (kept?.key === key ? kept : null));
  const [result, setResult] = useState<{ key: string; value: AssistResult } | null>(null);

  // the app was closed in the middle of a hand
  useEffect(() => {
    if (kept?.key === key) return;
    let here = true;
    void AsyncStorage.getItem(KEY).then((raw) => {
      const x = raw ? (JSON.parse(raw) as { key?: unknown; rack?: unknown }) : null;
      if (here && x?.key === key && Array.isArray(x.rack) && x.rack.length === RACK_SLOTS) setOwn((now) => (now?.key === key ? now : { key, rack: x.rack as Rack }));
    }).catch(() => { /* the rack starts sorted */ });
    return () => { here = false; };
  }, [key]);

  const rack = useMemo(() => rackOf(view.hand, own?.key === key ? own.rack : null), [view.hand, own, key]);
  const put = useCallback((next: Rack) => {
    kept = { key, rack: next };
    setOwn(kept);
    void AsyncStorage.setItem(KEY, JSON.stringify(kept)).catch(() => { /* only for a closed app */ });
  }, [key]);
  const setRack = useCallback((slots: Rack) => { if (isRackOf(slots, view.hand)) put(slots.slice()); }, [view.hand, put]);
  const assist = useCallback((kind: AssistKind) => {
    const { hand, okey, config, limit } = view;
    if (!config.assisted) return;
    if (kind === 'straight') put(arrangeStraight(hand, okey));
    else if (kind === 'pairs') put(arrangePairs(hand, okey));
    else if (kind === 'auto') put(arrangeAuto(hand, okey, config.mode));
    setResult({ key: `${key}:${view.version}`, value: kind === 'countStraight' ? { kind, ...countStraight(hand, okey, config.mode, limit.points) } : kind === 'countPairs' ? { kind, ...countPairs(hand, okey, config.mode, limit.pairs) } : { kind } });
  }, [view, key, put]);
  // a count is about the tiles it was made from
  return { rack, setRack, assist, result: result?.key === `${key}:${view.version}` ? result.value : null };
}
