import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { asRules } from '@/core/gl';
import { getSupabase } from '@/services/supabase/client';

import type { GameViewProps } from '../../games/types';

import { useLiveView } from '../talk/desk';

import { ARENA_URL, ArenaLink, type LinkStatus } from './link';
import { Predictor, Solo, type Runner } from './predict';
import type { ArenaView } from './referee';
import { HZ, type ArenaEvent, type ArenaResult, type ArenaSettings, type ArenaSim, type ArenaState, type BotLevel, type Input } from './types';

/** What a scene draws in one picture. */
export interface Frame<S extends ArenaState> { s: S; sure: S; at: number[]; events: ArenaEvent[]; seat: 0 | 1 | -1; running: boolean }

/** What the words around the picture need; changes a few times a second at most. */
export interface ArenaHud {
  status: LinkStatus;
  score: [number, number];
  /** Seconds left; 0 = the next goal wins. */
  left: number;
  /** 3, 2, 1 before the first whistle. */
  count: number;
  looks: [string, string];
  result: ArenaResult | null;
  error: string | null;
  /** Tries to reach the server; more than two mean it is still waking up. */
  tries: number;
  waitUntil: number | null;
  ping: number;
}

/**
 * A match of reflexes for a game's view: online through the arena server, or here against the computer. The scene calls `frame` once per picture;
 * the end is reported to the referee, which asks the arena itself (`kit/arena/referee.ts`).
 */
export function useArena<S extends ArenaState>(sim: ArenaSim<S>, { snapshot, session, playing, act }: Pick<GameViewProps, 'snapshot' | 'session' | 'playing' | 'act'>, look: string) {
  const local = session.id === 'local';
  const link = useRef<ArenaLink<S, Predictor<S>> | null>(null);
  const solo = useRef<Solo<S> | null>(null);
  const settings = snapshot.room.settings as ArenaSettings;
  const levels = (snapshot.lobby.raw as { levels?: Record<string, BotLevel> } | undefined)?.levels;
  const start = useMemo(() => sim.create(settings, 1), [sim, session.id]); // eslint-disable-line react-hooks/exhaustive-deps -- one start per match
  const blank: ArenaHud = { status: local ? 'play' : 'connect', score: [0, 0], left: Math.ceil(start.left / HZ), count: 0, looks: [look, ''], result: null, error: null, tries: 0, waitUntil: null, ping: 0 };
  const [hud, setHud] = useState(blank);
  const key = useRef('');
  const view = session.view as ArenaView | null;
  const ended = view?.how != null;

  const tell = useCallback(() => {
    const l = link.current;
    const r: Runner<S> | null = solo.current ?? l?.runner ?? null;
    const s = r?.sure ?? start;
    const status: LinkStatus = solo.current ? (s.won === null ? 'play' : 'over') : (l?.status ?? 'connect');
    const next: ArenaHud = {
      status, score: [...s.score], left: Math.max(0, Math.ceil(s.left / HZ)), count: status === 'play' && s.hold > 0 && s.left === start.left ? Math.ceil(s.hold / HZ) : 0, looks: [l?.looks[0] ?? (l ? '' : look), l?.looks[1] ?? ''],
      result: l?.result ?? (solo.current && s.won !== null ? { over: true, score: [...s.score], won: s.won, how: 'played', stats: sim.stats(s) } : null),
      error: l?.error ?? null, tries: l?.tries ?? 0, waitUntil: l?.wait ? l.wait.at + l.wait.ms : null, ping: l ? Math.round(l.ping / 10) * 10 : 0,
    };
    const k = JSON.stringify(next);
    if (k === key.current) return;
    key.current = k;
    setHud(next);
  }, [sim, start, look]);
  const now = useRef(tell);
  now.current = tell;
  useLiveView(useCallback(() => (solo.current ?? link.current?.runner)?.sure ?? null, []));

  const mounted = useRef(look);
  useEffect(() => {
    if (ended) return;
    if (local) {
      const level = Object.values(levels ?? {})[0] ?? 'medium';
      solo.current = new Solo(sim, sim.create(settings, Math.floor(Math.random() * 2 ** 32)), level, Math.random);
      now.current();
      return () => { solo.current = null; };
    }
    const l = new ArenaLink<S, Predictor<S>>({
      url: process.env.EXPO_PUBLIC_ARENA_URL || ARENA_URL, make: (first, seat) => new Predictor(sim, first, seat as 0 | 1 | -1), room: snapshot.room.id, look: mounted.current, changed: () => now.current(),
      token: async () => (await getSupabase().auth.getSession()).data.session?.access_token ?? null,
    });
    link.current = l;
    return () => { l.close(); link.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one line per match
  }, [session.id]);

  const frame = useCallback((dt: number, mine: Input): Frame<S> => {
    const r: Runner<S> | null = solo.current ?? link.current?.runner ?? null;
    asRules(() => { if (solo.current) solo.current.advance(dt, mine); else link.current?.advance(dt, mine); });
    now.current();
    if (!r) return { s: start, sure: start, at: sim.points(start), events: [], seat: 0, running: false };
    return { s: r.state, sure: r.sure, at: r.shown(), events: r.heard(), seat: r.seat, running: r.sure.won === null && (solo.current !== null || link.current?.status === 'play') };
  }, [sim, start]);

  // The end goes to the referee; it asks the arena itself, so the phones only say "look now".
  const report = useRef(act);
  report.current = act;
  const result = hud.result;
  useEffect(() => {
    if (!result || !playing || ended) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const go = async (n: number) => {
      const code = await report.current(local ? { type: 'report', result } : { type: 'report' }).catch(() => 'offline');
      if (alive && code && code !== 'duplicate' && code !== 'not_in_progress' && n < 10) timer = setTimeout(() => void go(n + 1), 1500);
    };
    void go(0);
    return () => { alive = false; clearTimeout(timer); };
  }, [result, playing, ended, local]);

  const shown: ArenaHud = result || !view?.result ? hud : { ...hud, status: 'over' as const, score: [view.result.score[0]!, view.result.score[1]!], result: view.result };
  return { hud: shown, frame };
}
