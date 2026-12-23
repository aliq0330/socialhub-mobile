import { create } from 'zustand';

import type { WorldEngine } from '@/features/world';

import type { HomeDoc, Id } from '../engine/types';
import { walkOf, type HomeWalk } from '../engine/walk';
import type { HomeInfo, HomeService, HomeState } from '../services';
import type { Eyes } from '../rendering/walkCamera';

interface VisitState {
  roomId: string | null;
  info: HomeInfo | null;
  doc: HomeDoc | null;
  walk: HomeWalk | null;
  state: HomeState;
  error: string | null;
  eyes: Eyes;
  service: HomeService | null;
  /** Set by the controls: the way to tell the others. */
  engine: WorldEngine | null;
  notice: string | null;
  setEyes(e: Eyes): void;
  load(roomId: string, service: HomeService): Promise<void>;
  /** Somebody switched something, or the owner changed the plan. */
  hint(what: 'plan' | 'state', id?: Id, on?: boolean): void;
  turnOn(id: Id, on: boolean): Promise<void>;
  leave(roomId: string): void;
}

let later: ReturnType<typeof setTimeout> | null = null;
/** Reads in the order they were asked: an answer that was overtaken is dropped. */
let asked = 0;

/** The home one is in. The database is the truth; what others announce is shown at once and read again after a moment. */
export const useVisitStore = create<VisitState>()((set, get) => {
  const read = async () => {
    const { roomId, service, info } = get();
    if (!roomId || !service) return;
    const mine = ++asked;
    const r = await service.ofRoom(roomId, get().doc ? info?.version : undefined);
    if (mine !== asked || get().roomId !== roomId) return;
    if (!r.ok) {
      // a hiccup while inside changes nothing
      if (!get().doc) set({ error: r.message });
      return;
    }
    const { doc, state, ...rest } = r.value;
    const next = doc ?? get().doc;
    set({ info: rest, state, error: null, doc: next, walk: doc || !get().walk ? next && walkOf(next) : get().walk });
  };
  return {
    roomId: null,
    info: null,
    doc: null,
    walk: null,
    state: {},
    error: null,
    eyes: 'behind',
    service: null,
    engine: null,
    notice: null,
    setEyes: (eyes) => set({ eyes }),
    async load(roomId, service) {
      if (get().roomId !== roomId) set({ roomId, info: null, doc: null, walk: null, state: {}, error: null });
      set({ service });
      await read();
    },
    hint(what, id, on) {
      const { state, doc } = get();
      if (what === 'state' && id && typeof on === 'boolean' && doc && (doc.items.some((i) => i.id === id) || doc.openings.some((o) => o.id === id))) set({ state: { ...state, [id]: on } });
      if (later) clearTimeout(later);
      later = setTimeout(() => void read(), what === 'plan' ? 150 : 900);
    },
    async turnOn(id, on) {
      const { info, service, engine, state } = get();
      if (!info || !service || !info.canUse) return;
      set({ state: { ...state, [id]: on } });
      const r = await service.use(info.ownerId, id, on);
      if (!r.ok) {
        set({ state: { ...get().state, [id]: !on }, notice: r.message });
        setTimeout(() => set({ notice: null }), 2600);
        return;
      }
      engine?.announceHome({ what: 'state', id, on });
    },
    leave(roomId) {
      if (get().roomId === roomId) set({ roomId: null, info: null, doc: null, walk: null, state: {}, error: null, engine: null, notice: null });
    },
  };
});
