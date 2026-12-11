import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { JoinedRoom } from '../engine/ports';
import { worldLayouts } from '../layouts';
import { WorldEngine, type RenderState, type WorldEngineEvent } from '../engine/worldEngine';

import { useWorldContext } from './useWorldContext';
import { translate } from '../../../core/i18n/translate.ts';


export interface EngineHandle {
  engine: WorldEngine | null;
  /** Latest frame (updated ~30 times per second). */
  frame: RenderState | null;
  events: readonly WorldEngineEvent[];
  error: string | null;
}

/**
 * Starts a WorldEngine for a joined room and drives it from the display refresh: the engine ticks on every
 * animation frame; React re-renders at most ~30 times per second. Pauses with the app (background), and
 * leaves no timers behind when the screen closes.
 */
export function useWorldEngine(joined: JoinedRoom | null, background = false): EngineHandle {
  const { services, me } = useWorldContext();
  // Covered by another screen (a game table): the engine keeps ticking (movement sync, heartbeat, so the player stays in the
  // venue) but the hidden screen re-renders only twice a second.
  const uiEvery = useRef(33);
  uiEvery.current = background ? 500 : 33;
  const [handle, setHandle] = useState<EngineHandle>({ engine: null, frame: null, events: [], error: null });
  const eventsRef = useRef<WorldEngineEvent[]>([]);

  const roomId = joined?.room.id;
  useEffect(() => {
    if (!joined) return undefined;
    const layout = worldLayouts.get(joined.room.venueId);
    if (!layout) {
      setHandle({ engine: null, frame: null, events: [], error: translate('multiplayer.useWorldEngine.mapAvailableYet', { venueId: joined.room.venueId }) });
      return undefined;
    }
    const engine = new WorldEngine({ layout, self: me, joined, transport: services.createTransport(), rooms: services.rooms });
    eventsRef.current = [];
    const off = engine.on((e) => {
      eventsRef.current = [...eventsRef.current.slice(-30), e];
    });
    engine.start();
    if (services.demo) void services.demo.populate(joined.room.id, joined.room.venueId, 2);

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') engine.appForegrounded();
      else engine.appBackgrounded();
    });

    let raf = 0;
    let lastRender = 0;
    let alive = true;
    const loop = (t: number) => {
      if (!alive) return;
      engine.tick();
      if (t - lastRender >= uiEvery.current) {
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
  }, [roomId]);

  return handle;
}
