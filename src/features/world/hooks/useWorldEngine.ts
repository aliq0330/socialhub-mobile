import { useEffect, useRef, useState, type RefObject } from 'react';
import { AppState } from 'react-native';

import type { JoinedRoom } from '../engine/ports';
import { worldLayouts } from '../layouts';
import { WorldEngine, type Building, type RenderState, type WorldEngineEvent } from '../engine/worldEngine';

import { useWorldContext } from './useWorldContext';
import { translate } from '../../../core/i18n/translate.ts';


export interface EngineHandle {
  engine: WorldEngine | null;
  /** Latest frame (updated ~30 times per second, ~10 while `calm`). */
  frame: RenderState | null;
  events: readonly WorldEngineEvent[];
  error: string | null;
}

/**
 * Starts a WorldEngine for a joined room and drives it from the display refresh: the engine ticks on every
 * animation frame; React re-renders at most ~30 times per second. Pauses with the app (background), and
 * leaves no timers behind when the screen closes. `building`: the storeys of a room another module draws (undefined for an ordinary venue,
 * null while they are being read); a new one replaces the old while people are inside. `calm`: an old phone is not asked to work out the whole
 * screen thirty times a second; the 3D view then reads the people from the engine itself.
 */
export function useWorldEngine(joined: JoinedRoom | null, background = false, building?: Building | null, calm?: RefObject<boolean>): EngineHandle {
  const { services, me } = useWorldContext();
  // Covered by another screen (a game table): the engine keeps ticking (movement sync, heartbeat, so the player stays in the
  // venue) but the hidden screen re-renders only twice a second.
  const covered = useRef(background);
  covered.current = background;
  const [handle, setHandle] = useState<EngineHandle>({ engine: null, frame: null, events: [], error: null });
  const eventsRef = useRef<WorldEngineEvent[]>([]);

  // the epoch as well: from spectator into the room is a new way in
  const roomId = joined ? `${joined.room.id}:${joined.epoch}` : undefined;
  const buildingRef = useRef(building);
  buildingRef.current = building;
  const waits = building === null;
  useEffect(() => {
    if (!joined || waits) return undefined;
    const own = buildingRef.current ?? undefined;
    const layout = own?.layouts[0] ?? worldLayouts.get(joined.room.venueId);
    if (!layout) {
      setHandle({ engine: null, frame: null, events: [], error: translate('multiplayer.useWorldEngine.mapAvailableYet', { venueId: joined.room.venueId }) });
      return undefined;
    }
    const engine = new WorldEngine({ layout, building: own, self: me, joined, transport: services.createTransport(), rooms: services.rooms });
    eventsRef.current = [];
    const off = engine.on((e) => {
      eventsRef.current = [...eventsRef.current.slice(-30), e];
    });
    engine.start();
    if (services.demo && !own) void services.demo.populate(joined.room.id, joined.room.venueId, 2);

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') engine.appForegrounded();
      // iOS says `inactive` when a notification or the Control Centre is pulled over the app: that is not leaving.
      else if (state === 'background') engine.appBackgrounded();
    });

    let raf = 0;
    let lastRender = 0;
    let alive = true;
    const loop = (t: number) => {
      if (!alive) return;
      engine.tick();
      if (t - lastRender >= (covered.current ? 500 : calm?.current ? 100 : 33)) {
        lastRender = t;
        setHandle({ engine, frame: engine.getRenderState(), events: eventsRef.current, error: null });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      sub.remove();
      off();
      engine.dispose();
    };
    // The engine is created once per joined room; identity of `me`/`services` is stable per session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, waits]);

  const engine = handle.engine;
  const shown = useRef(building);
  useEffect(() => {
    if (engine && building && shown.current !== building) engine.setBuilding(building);
    shown.current = building;
  }, [engine, building]);

  return handle;
}
