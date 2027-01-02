import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { asRules } from '@/core/gl';
import { useCurrentUserId } from '@/features/account/public';
import { getSupabase } from '@/services/supabase/client';

import { personName } from '../../labels';
import type { GameViewProps } from '../../games/types';

import { useLiveView } from '../talk/desk';

import { ARENA_URL, ArenaLink, type LinkStatus } from './link';
import { goers } from './goers';
import { createPartyStore } from './partyStore';
import { PartyLine, PartySolo, type PartyFrame, type PartyRunner, type PartySim, type PartyView } from './party';
import type { ArenaView } from './referee';
import type { ArenaResult, ArenaSettings, BotLevel, Input } from './types';

/** Without a picture for so long (the 3D view cannot start) the line is opened all the same. */
const BLIND_MS = 12_000;

export interface PartyScene<V> extends PartyFrame<V> { seat: number; running: boolean }

/** What the words around the picture need; `game` is the game's own summary, compared as text: put only things in it that change a few times a second. */
export interface PartyHud<H> {
  status: LinkStatus;
  game: H | null;
  looks: string[];
  result: ArenaResult | null;
  error: string | null;
  tries: number;
  waitUntil: number | null;
  /** Seats of people who are out for good, as bits. */
  gone: number;
}

/** A match for more than two for a game's view (`party.ts`): on the arena server, or here with the computers. The scene calls `frame` once per picture.
 * `coarse`: what of the summary the view itself shows. With it `hud.game` is only as fresh as that, and the parts that follow the rest read `store` (`partyStore.ts`). */
export function useParty<S, V extends PartyView, H>(sim: PartySim<S, V>, { snapshot, session, playing, act }: Pick<GameViewProps, 'snapshot' | 'session' | 'playing' | 'act'>, look: string, digest: (v: V) => H, coarse?: (h: H) => unknown) {
  const me = useCurrentUserId();
  const local = session.id === 'local';
  const link = useRef<ArenaLink<V, PartyLine<S, V>> | null>(null);
  const solo = useRef<PartySolo<S, V> | null>(null);
  const levels = (snapshot.lobby.raw as { levels?: Record<string, BotLevel> } | undefined)?.levels;
  const people = session.players.length;
  const settings = useMemo<ArenaSettings>(() => (local ? { ...snapshot.room.settings, company: people } : snapshot.room.settings) as ArenaSettings, [local, session.id]); // eslint-disable-line react-hooks/exhaustive-deps -- the rules of one match do not change
  const [hud, setHud] = useState<PartyHud<H>>({ status: local ? 'play' : 'connect', game: null, looks: [], result: null, error: null, tries: 0, waitUntil: null, gone: 0 });
  const [store] = useState(() => createPartyStore<H>());
  const key = useRef('');
  const view = session.view as ArenaView | null;
  const ended = view?.how != null;

  const tell = useCallback(() => {
    const l = link.current;
    const r: PartyRunner<V> | null = solo.current ?? l?.runner ?? null;
    const over = solo.current ? sim.over(solo.current.state) : false;
    const game = r ? digest(r.sure) : null;
    store.setState({ game });
    const next: PartyHud<H> = {
      status: solo.current ? (over ? 'over' : 'play') : (l?.status ?? 'connect'), game, looks: l?.looks ?? [look],
      result: l?.result ?? (solo.current && over ? { over: true, how: 'played', ...sim.result(solo.current.state) } : null),
      error: l?.error ?? null, tries: l?.tries ?? 0, waitUntil: l?.wait ? l.wait.at + l.wait.ms : null, gone: r?.sure.gone ?? 0,
    };
    const k = JSON.stringify(coarse && game ? { ...next, game: coarse(game) } : next);
    if (k === key.current) return;
    key.current = k;
    setHud(next);
  }, [sim, look, digest, coarse, store]);
  const now = useRef(tell);
  now.current = tell;
  useLiveView(useCallback(() => (solo.current ?? link.current?.runner)?.sure ?? null, []));

  const mounted = useRef(look);
  /** Opens the line: the match waits for people who are not there yet, so a phone says it is there once its scene can be drawn and misses nothing of the opening. */
  const arrive = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (ended) return;
    if (local) {
      const first = Object.values(levels ?? {});
      const seats = sim.seats(settings, people);
      const state = sim.create(settings, seats, Math.floor(Math.random() * 2 ** 32), 1);
      if (mounted.current) sim.look?.(state, 0, mounted.current);
      solo.current = new PartySolo(sim, state, Array.from({ length: seats - 1 }, (_, i) => first[i] ?? first[0] ?? 'medium'), Math.random);
      now.current();
      return () => { solo.current = null; };
    }
    const open = () => {
      clearTimeout(blind);
      arrive.current = null;
      link.current = new ArenaLink<V, PartyLine<S, V>>({
        url: process.env.EXPO_PUBLIC_ARENA_URL || ARENA_URL, make: (start, seat) => new PartyLine(sim, start, seat), room: snapshot.room.id, look: mounted.current, changed: () => now.current(),
        token: async () => (await getSupabase().auth.getSession()).data.session?.access_token ?? null,
      });
    };
    const blind = setTimeout(open, BLIND_MS);
    arrive.current = open;
    return () => { clearTimeout(blind); arrive.current = null; link.current?.close(); link.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one line per match
  }, [session.id]);

  const pause = useRef(0);
  const frame = useCallback((dt: number, mine: Input): PartyScene<V> | null => {
    asRules(() => arrive.current?.());
    const r: PartyRunner<V> | null = solo.current ?? link.current?.runner ?? null;
    asRules(() => { if (solo.current) solo.current.advance(dt, mine); else link.current?.advance(dt, mine); });
    // the words need no sixty looks a second
    pause.current += dt;
    if (pause.current > 0.08) { pause.current = 0; now.current(); }
    if (!r) return null;
    return { ...r.shown(), seat: r.seat, running: solo.current !== null || link.current?.status === 'play' };
  }, []);

  const report = useRef(act);
  report.current = act;
  const result = hud.result;

  // who goes is named for a few seconds; who was away for too long is told so until the match ends
  const gone = hud.gone;
  const named = useRef(0);
  const mine = session.players.findIndex((p) => p.id === me);
  useEffect(() => {
    const fresh = session.players.filter((_, i) => ((gone & ~named.current) >> i) & 1);
    named.current = gone;
    if (fresh.length === 0) return;
    goers.setState({ names: fresh.map(personName).join(', '), me: mine >= 0 && ((gone >> mine) & 1) === 1 });
    const id = setTimeout(() => goers.setState({ names: '' }), 5000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per person who goes
  }, [gone]);
  useEffect(() => () => goers.setState({ names: '', me: false }), [session.id]);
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

  return { hud: result || !view?.result ? hud : { ...hud, status: 'over' as const, result: view.result }, frame, store, local, seats: sim.seats(settings, people) };
}
