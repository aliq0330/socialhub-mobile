import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { AppState } from 'react-native';

import { GAME_MANIFESTS } from '../engine/catalog';
import { clockOffset, isNewer, msLeft, pollInterval } from '../engine/sync';
import type { GameAction, RoomGift, RoomSnapshot } from '../engine/types';
import { gamesService, newActionId, type RealtimeStatus } from '../services';
import type { TableLink, TableStatus } from '../table/link';
import { missing, withTable } from '../table/overlay';
import { isTableGame, type TablePicture } from '../table/wire';

import { gameKeys } from './gameQueries';

/** Rules of these games run in the game-referee function (docs/GAME-REFEREE.md): moves and overdue phases go there. */
const REFEREE = new Set(GAME_MANIFESTS.filter((m) => m.referee).map((m) => m.id));

/** With the table line on, the database is only asked now and then: it is told that I am still in the room. */
const TABLE_POLL_MS = 300_000;

export interface GameRoomState {
  snapshot: RoomSnapshot | null;
  /** Message of the last failed snapshot request (null once one succeeds again). */
  error: string | null;
  /** Error code of the last failed snapshot (`not_found` when the room is gone or not visible). */
  errorCode: string | null;
  realtime: RealtimeStatus;
  /** Device clock minus server clock, ms (for countdowns only). */
  offset: number;
  refresh(): Promise<void>;
  /** Sends one move. Resolves with the server's answer code (null = accepted). */
  act(action: GameAction): Promise<string | null>;
  pendingAction: boolean;
  /** Set by who shows the gifts of the room. */
  gift: RefObject<((g: RoomGift) => void) | null>;
}

/**
 * One game room, kept current:
 *  - Realtime hint `game:<room>` -> fetch a snapshot (the hint carries no data).
 *  - Polling as a safety net (and as the presence heartbeat), slower while Realtime is connected.
 *  - When a phase deadline passes on the (server-corrected) clock, fetch: the server advances the phase.
 *  - Coming back from the background -> fetch.
 *  - Out-of-order answers never replace a newer snapshot (`isNewer`).
 *  - A match on the table server (docs/TABLE-SERVER.md) comes over its own line instead: every change is sent, moves go there, and the database is
 *    asked only when the match is over. When that line does not work, everything above takes over again.
 * The subscription and timers are removed when the screen unmounts.
 */
export function useGameRoom(roomId: string, me: string | null = null): GameRoomState {
  const [stored, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [table, setTable] = useState<{ status: TableStatus; picture: TablePicture | null } | null>(null);
  const link = useRef<TableLink | null>(null);
  const queries = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [realtime, setRealtime] = useState<RealtimeStatus>('connecting');
  const [offset, setOffset] = useState(0);
  const [pendingAction, setPendingAction] = useState(false);
  const latest = useRef<RoomSnapshot | null>(null);
  const inFlight = useRef(false);
  const again = useRef(false);
  const mounted = useRef(true);
  /** Who shows a gift that arrives (`kit/talk/`). */
  const gift = useRef<((g: RoomGift) => void) | null>(null);

  const accept = useCallback((next: RoomSnapshot) => {
    if (!isNewer(next, latest.current)) return;
    latest.current = next;
    setSnapshot(next);
  }, []);

  /** The referee function has answered: from here on its word counts, not the table server's last picture. */
  const judged = useCallback((next: RoomSnapshot) => {
    accept(next);
    setTable((x) => (x?.status === 'off' && x.picture ? { status: 'off', picture: null } : x));
  }, [accept]);

  const refresh = useCallback(async () => {
    if (!roomId) return;
    // One request at a time; a hint that arrives meanwhile triggers exactly one more.
    if (inFlight.current) {
      again.current = true;
      return;
    }
    inFlight.current = true;
    try {
      do {
        again.current = false;
        const sentAt = Date.now();
        const r = await gamesService.state(roomId);
        if (!mounted.current) return;
        if (r.ok) {
          setOffset(clockOffset(r.value.serverNow, sentAt, Date.now()));
          accept(r.value);
          setError(null);
          setErrorCode(null);
        } else {
          setError(r.error.message);
          setErrorCode(r.error.code);
        }
      } while (again.current && mounted.current);
    } finally {
      inFlight.current = false;
    }
  }, [roomId, accept]);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    const unsubscribe = gamesService.subscribeRoom(roomId, {
      onChange: () => void refresh(),
      onChat: () => void queries.refetchQueries({ queryKey: gameKeys.chat(roomId), type: 'active' }),
      onGift: (g) => gift.current?.(g), onStatus: setRealtime,
    });
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      link.current?.wake();
      void refresh();
    });
    return () => {
      mounted.current = false;
      unsubscribe();
      sub.remove();
    };
  }, [roomId, refresh, queries]);

  // The running match on the table server.
  const live = stored?.session?.status === 'in_progress' && stored.me?.status === 'joined' && isTableGame(stored.room.gameId) ? stored.session.id : null;
  useEffect(() => {
    if (!live) return;
    const l: TableLink | null = gamesService.table(roomId, () => {
      if (link.current !== l || !l) return;
      setTable({ status: l.status, picture: l.picture });
      if (l.status === 'over' || l.status === 'off') void refresh();
    }, () => void queries.refetchQueries({ queryKey: gameKeys.chat(roomId), type: 'active' }));
    link.current = l;
    setTable(l ? { status: l.status, picture: null } : { status: 'off', picture: null });
    return () => {
      link.current = null;
      l?.close();
      setTable(null);
    };
  }, [live, roomId, refresh, queries]);
  // Until the line has said that this match is not judged there, the referee function is left alone: whoever is asked first is the judge.
  const held = live !== null && table?.status !== 'off';
  const picture = table?.picture ?? null;
  const snapshot = useMemo(() => withTable(stored, picture, held), [stored, picture, held]);
  // Somebody left the room: only the database knows it, and only our word makes the table ask.
  useEffect(() => { if (missing(stored, picture)) link.current?.look(); }, [stored, picture]);

  // Safety-net polling (also the presence heartbeat).
  const interval = table?.status === 'on' && live ? TABLE_POLL_MS : pollInterval(snapshot, realtime === 'connected');
  useEffect(() => {
    if (interval === null) return;
    const id = setInterval(() => void refresh(), interval);
    return () => clearInterval(id);
  }, [interval, refresh]);

  // Deadline: ask again just after it passes, so the server runs the next phase (or starts a quick-match room whose timer ran out).
  const refereed = REFEREE.has(snapshot?.room.gameId ?? '');
  const seat = snapshot?.session?.players.findIndex((p) => p.id === me) ?? -1;
  const deadline =
    refereed && snapshot?.session?.status === 'in_progress'
      ? null
      : snapshot?.session?.status === 'in_progress'
      ? snapshot.session.deadline
      : snapshot?.room.status === 'waiting'
        ? snapshot.lobby.hall?.until ?? snapshot.lobby.autoStartAt
        : null;
  useEffect(() => {
    const left = msLeft(deadline, offset, Date.now());
    if (left === null) return;
    const id = setTimeout(() => void refresh(), left + 300);
    return () => clearTimeout(id);
  }, [deadline, offset, refresh]);

  // A referee game has no clock of its own in the database: a player's phone tells the referee that time is up (or that the match must be
  // dealt). Every player does, a moment apart by seat, so one phone that is asleep stops nobody; the server ignores the ones too many.
  const session = refereed && !held ? snapshot?.session : null;
  const overdue = session?.status === 'in_progress' ? session.deadline : null;
  const version = session?.version ?? 0;
  useEffect(() => {
    if (seat < 0 || !overdue) return;
    let id: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const r = await gamesService.referee(roomId, null);
      if (!mounted.current) return;
      if (r.ok) judged(r.value.snapshot);
      id = setTimeout(() => void tick(), 2500 + seat * 400);
    };
    id = setTimeout(() => void tick(), (msLeft(overdue, offset, Date.now()) ?? 0) + 150 + seat * 450);
    return () => clearTimeout(id);
  }, [roomId, seat, overdue, version, offset, judged]);

  const act = useCallback(
    async (action: GameAction): Promise<string | null> => {
      setPendingAction(true);
      try {
        const id = newActionId();
        if (held && link.current) {
          const a = await link.current.act(id, action);
          if (a.by === 'table') return a.error;
        }
        const r = refereed ? await gamesService.referee(roomId, { actionId: id, action }) : await gamesService.act(roomId, id, action);
        if (!r.ok) return r.error.code;
        judged(r.value.snapshot);
        return r.value.error;
      } finally {
        if (mounted.current) setPendingAction(false);
      }
    },
    [roomId, judged, refereed, held],
  );

  // During a match on the table server its line is the one that counts.
  const line: RealtimeStatus = held && picture ? (table?.status === 'connect' ? 'reconnecting' : 'connected') : realtime;

  return { snapshot, error, errorCode, realtime: line, offset, refresh, act, pendingAction, gift };
}

/** Re-renders every `stepMs` while a deadline is running; returns the milliseconds left (display only). */
export function useCountdown(deadline: string | null, offset: number, stepMs = 250): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!deadline) return;
    const id = setInterval(() => setNow(Date.now()), stepMs);
    return () => clearInterval(id);
  }, [deadline, stepMs]);
  return msLeft(deadline, offset, now);
}
