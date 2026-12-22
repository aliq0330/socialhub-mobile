import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { gamesService } from '../../../services';

import { eyes, type View as Match } from '../engine/engine';
import { ERASER, apply, blank, partOf, readPacket, unpack, type Ink, type Packet, type Stroke } from './ink';
import { openNet, recognise, type Net, type PackedNet } from './recognise';
import { keepSheet } from './sheets';

/* eslint-disable @typescript-eslint/no-require-imports */
type Body = Packet extends infer P ? (P extends { turn: number } ? Omit<P, 'turn'> : never) : never;
const SEND_MS = 110;
const SHEET_MS = 4000;
let net: Net | null = null;

export interface InkHandle {
  ink: Ink;
  live: Stroke | null;
  /** My pen: position in 0..1000. */
  down(x: number, y: number, c: number, w: number): void;
  move(x: number, y: number): void;
  up(): void;
  change(m: Extract<Body, { k: 'fill' | 'undo' | 'clear' }>): void;
}

/**
 * The sheet of this turn. My own lines appear at once and leave in small packets; somebody else's arrive over the private topic of the room and are
 * played out smoothly; the computer's drawings are drawn on this phone, line by line.
 */
export function useInk({ v, session, room, me, offset, steady }: { v: Match; session: string; room: string; me: string | null; offset: number; steady: boolean }): InkHandle {
  const [ink, setInk] = useState<Ink>(() => blank(v.turn));
  const [live, setLive] = useState<Stroke | null>(null);
  const local = session === 'local';
  const mine = me !== null && v.drawer === me;
  const cur = useRef(ink);
  const pen = useRef<{ s: Stroke; sent: number; frame: number | null } | null>(null);
  const line = useRef<{ send(p: object): void } | null>(null);
  const dirty = useRef(true);
  const next = useRef(1);

  const put = useCallback((n: Ink) => {
    if (n === cur.current) return;
    cur.current = n;
    setInk(n);
    keepSheet(session, n);
  }, [session]);

  useEffect(() => { keepSheet(session, cur.current); }, [session]);

  // A new turn, a new sheet.
  useEffect(() => {
    if (cur.current.turn === v.turn) return;
    pen.current = null;
    setLive(null);
    dirty.current = true;
    next.current = 1;
    put(blank(v.turn));
  }, [v.turn, put]);

  const tell = useCallback((m: Body) => { line.current?.send({ ...m, turn: cur.current.turn }); }, []);
  const flush = useCallback(() => {
    const p = pen.current;
    if (!p || p.s.p.length <= p.sent) return;
    tell({ k: 'pts', id: p.s.id, c: p.s.c, w: p.s.w, at: p.sent, p: p.s.p.slice(p.sent) });
    p.sent = p.s.p.length;
  }, [tell]);

  // Somebody else's (or my own) topic. Packets are cut into points and played out a few per frame, so 9 packets a second look like one hand.
  useEffect(() => {
    if (local || v.phase === 'done') return;
    let queue: Packet[] = [];
    let frame: number | null = null;
    const play = () => {
      frame = null;
      const take = Math.max(1, Math.ceil(queue.length / 8));
      let n = cur.current;
      for (const m of queue.splice(0, take)) n = apply(n, m);
      put(n);
      if (queue.length > 0) frame = requestAnimationFrame(play);
    };
    const topic = gamesService.drawing(room, v.drawer, (raw) => {
      const m = mine ? null : readPacket(raw);
      if (!m || m.turn !== cur.current.turn || queue.length > 6000) return;
      if (m.k === 'pts') for (let i = 0; i < m.p.length; i += 2) queue.push({ ...m, at: m.at + i, p: m.p.slice(i, i + 2) });
      else queue.push(m);
      frame ??= requestAnimationFrame(play);
    });
    line.current = mine ? topic : null;
    const beat = mine ? setInterval(flush, SEND_MS) : null;
    // The whole sheet every few seconds: for people who came later and for packets that got lost.
    const whole = mine ? setInterval(() => {
      if (!dirty.current && Math.random() < 0.5) return;
      dirty.current = false;
      flush();
      tell({ k: 'all', paper: cur.current.paper, strokes: [...cur.current.strokes, ...(pen.current ? [pen.current.s] : [])] });
    }, SHEET_MS) : null;
    return () => {
      line.current = null;
      if (beat) clearInterval(beat);
      if (whole) clearInterval(whole);
      if (frame !== null) cancelAnimationFrame(frame);
      queue = [];
      topic.close();
    };
  }, [local, room, v.drawer, mine, v.phase === 'done', put, flush, tell]); // eslint-disable-line react-hooks/exhaustive-deps -- the topic belongs to the drawer

  // The computer draws.
  const hand = useMemo(() => {
    if (!v.art) return null;
    const all = (require('../../../../../../assets/games/sketch/doodles.json') as Record<string, string[]>)[v.art];
    const one = all?.[v.turn % (all.length || 1)];
    return one ? unpack(one) : null;
  }, [v.art, v.turn]);
  useEffect(() => {
    if (!hand || (v.phase !== 'draw' && v.phase !== 'reveal')) return;
    const crayon = [0, 10, 3, 11, 15, 7][v.turn % 6]!;
    const from = v.until - v.seconds * 1000;
    const length = Math.min(v.seconds * 450, 34_000);
    let id: ReturnType<typeof setInterval> | null = null;
    const show = () => {
      const share = v.phase === 'reveal' ? 1 : (Date.now() - offset - from) / length;
      put({ turn: v.turn, paper: null, strokes: partOf(hand, share, () => ({ c: crayon, w: 1 })) });
      if (share >= 1 && id) { clearInterval(id); id = null; }
    };
    id = setInterval(show, 50);
    show();
    return () => { if (id) clearInterval(id); };
  }, [hand, v.phase, v.turn, v.until, v.seconds, offset, put]);

  // Computers look at the paper (matches on the phone only).
  useEffect(() => {
    if (!local) return;
    let at: Ink | null = null;
    let seen: { art: string; p: number }[] = [];
    eyes.look = () => {
      const now = cur.current;
      if (at !== now) {
        at = now;
        const lines = now.strokes.filter((s) => s.c !== ERASER).map((s) => s.p);
        net ??= openNet(require('../../../../../../assets/games/sketch/net.json') as PackedNet);
        seen = lines.reduce((a, p) => a + p.length, 0) < 12 ? [] : recognise(net, lines);
      }
      return seen;
    };
    return () => { eyes.look = null; };
  }, [local]);

  const down = useCallback((x: number, y: number, c: number, w: number) => {
    const s: Stroke = { id: next.current, c, w, p: [Math.round(x), Math.round(y)] };
    next.current += 1;
    pen.current = { s, sent: 0, frame: null };
    dirty.current = true;
    setLive({ ...s, p: [...s.p] });
  }, []);
  const move = useCallback((x: number, y: number) => {
    const p = pen.current;
    if (!p || p.s.p.length > 3900) return;
    const lx = p.s.p.at(-2)!;
    const ly = p.s.p.at(-1)!;
    const k = steady ? 0.5 : 1;
    const nx = Math.round(Math.min(1000, Math.max(0, lx + (x - lx) * k)));
    const ny = Math.round(Math.min(1000, Math.max(0, ly + (y - ly) * k)));
    if (Math.hypot(nx - lx, ny - ly) < 5) return;
    p.s.p.push(nx, ny);
    p.frame ??= requestAnimationFrame(() => { p.frame = null; if (pen.current === p) setLive({ ...p.s, p: [...p.s.p] }); });
  }, [steady]);
  const up = useCallback(() => {
    const p = pen.current;
    if (!p) return;
    flush();
    pen.current = null;
    if (p.frame !== null) cancelAnimationFrame(p.frame);
    put(apply(cur.current, { turn: cur.current.turn, k: 'pts', id: p.s.id, c: p.s.c, w: p.s.w, at: 0, p: p.s.p }));
    setLive(null);
  }, [flush, put]);
  const change = useCallback((m: Extract<Body, { k: 'fill' | 'undo' | 'clear' }>) => {
    dirty.current = true;
    put(apply(cur.current, { ...m, turn: cur.current.turn } as Packet));
    tell(m);
  }, [put, tell]);

  return { ink, live, down, move, up, change };
}
