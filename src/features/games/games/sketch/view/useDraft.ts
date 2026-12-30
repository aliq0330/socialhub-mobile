import { useCallback, useEffect, useRef, useState } from 'react';

import { roomLeft } from '../engine/post';
import { apply, blank, type Ink, type Packet, type Stroke } from './ink';

/** Drawings that are not sent yet: the sheet can be closed and opened again without losing one. */
const drafts = new Map<string, Ink>();

/** My own sheet of a game in a chat: nobody watches while I draw, so nothing leaves the phone before it is sent (docs/CHAT-GAMES.md). */
export function useDraft(key: string, steady: boolean) {
  const [ink, setInk] = useState<Ink>(() => drafts.get(key) ?? blank(1));
  const [live, setLive] = useState<Stroke | null>(null);
  const cur = useRef(ink);
  const pen = useRef<Stroke | null>(null);
  const frame = useRef<number | null>(null);
  const put = useCallback((n: Ink) => { cur.current = n; drafts.set(key, n); setInk(n); }, [key]);
  useEffect(() => () => { if (frame.current !== null) cancelAnimationFrame(frame.current); }, []);

  const down = useCallback((x: number, y: number, c: number, w: number) => {
    if (!roomLeft(cur.current)) return;
    const id = 1 + Math.max(0, ...cur.current.strokes.map((s) => s.id));
    pen.current = { id, c, w, p: [Math.round(x), Math.round(y)] };
    setLive({ ...pen.current, p: [...pen.current.p] });
  }, []);
  const move = useCallback((x: number, y: number) => {
    const p = pen.current?.p;
    if (!p || p.length > 3900) return;
    const [lx, ly] = [p.at(-2)!, p.at(-1)!];
    const k = steady ? 0.5 : 1;
    const nx = Math.round(Math.min(1000, Math.max(0, lx + (x - lx) * k)));
    const ny = Math.round(Math.min(1000, Math.max(0, ly + (y - ly) * k)));
    if (Math.hypot(nx - lx, ny - ly) < 5) return;
    p.push(nx, ny);
    frame.current ??= requestAnimationFrame(() => { frame.current = null; if (pen.current) setLive({ ...pen.current, p: [...pen.current.p] }); });
  }, [steady]);
  const up = useCallback(() => {
    const s = pen.current;
    if (!s) return;
    pen.current = null;
    // a dot: a line of one point is none
    const p = s.p.length < 4 ? [...s.p, Math.min(1000, s.p[0]! + 1), s.p[1]!] : s.p;
    put(apply(cur.current, { turn: cur.current.turn, k: 'pts', id: s.id, c: s.c, w: s.w, at: 0, p }));
    setLive(null);
  }, [put]);
  const change = useCallback((m: { k: 'fill'; id: number | null; c: number } | { k: 'undo' } | { k: 'clear' }) => put(apply(cur.current, { ...m, turn: cur.current.turn } as Packet)), [put]);
  const forget = useCallback(() => { drafts.delete(key); }, [key]);

  return { ink, live, down, move, up, change, forget };
}
