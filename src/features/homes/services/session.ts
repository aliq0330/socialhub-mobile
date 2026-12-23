import { commit, historyOf, redo, seal, undo, type History } from '../engine/history.ts';
import { normalizeDoc } from '../engine/normalize.ts';
import type { HomeDoc } from '../engine/types.ts';
import type { HomeInfo, HomeResult, HomeService, HomeState } from './homeService.ts';
import type { Shelf } from './phoneHomeService.ts';

/** `none`: nothing to save yet. `offline`: kept on the phone, tried again by itself. `conflict`: saved from another phone meanwhile. */
export type SaveStatus = 'none' | 'saved' | 'dirty' | 'saving' | 'offline' | 'failed' | 'conflict';

export interface SessionView {
  /** Null until opened, or when there is no home yet (`fresh`). */
  history: History<HomeDoc> | null;
  info: HomeInfo | null;
  state: HomeState;
  status: SaveStatus;
  /** What went wrong, to be shown. */
  problem: string | null;
  /** Changes that never reached the server were found on this phone and are open now. */
  recovered: boolean;
}

export interface SessionTimers {
  set(fn: () => void, ms: number): unknown;
  clear(id: unknown): void;
  now(): number;
}
const TIMERS: SessionTimers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>), now: () => Date.now() };

const QUIET_MS = 2500;
const LONGEST_MS = 20_000;
const DRAFT_MS = 500;
const RETRY_MS = [5_000, 15_000, 45_000, 90_000];

/**
 * One home open in the editor: its undo steps, saving by itself, and what happens when that does not work. Every change is on the phone after half a second
 * and on the server after a short pause. The server refuses a save made on an old version, so two phones can never overwrite each other silently.
 */
export class HomeSession {
  private view: SessionView = { history: null, info: null, state: {}, status: 'none', problem: null, recovered: false };
  private base = 0;
  private saved: HomeDoc | null = null;
  private readonly listeners = new Set<() => void>();
  private saveTimer: unknown = null;
  private draftTimer: unknown = null;
  private dirtySince = 0;
  private tries = 0;
  private running: Promise<boolean> | null = null;
  private closed = false;
  private readonly service: HomeService;
  private readonly shelf: Shelf;
  private readonly key: string;
  private readonly timers: SessionTimers;
  /** Called after each save that worked: tells visitors. */
  onSaved: ((version: number) => void) | null = null;

  constructor(service: HomeService, shelf: Shelf, userId: string, timers: SessionTimers = TIMERS) {
    this.service = service;
    this.shelf = shelf;
    this.key = `socialhub.homes.draft.${userId}`;
    this.timers = timers;
  }

  get = (): SessionView => this.view;
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  private set(change: Partial<SessionView>): void {
    this.view = { ...this.view, ...change };
    for (const l of [...this.listeners]) l();
  }

  get doc(): HomeDoc | null {
    return this.view.history?.now ?? null;
  }

  /** Reads the home. The value tells whether there is one. */
  async open(): Promise<HomeResult<boolean>> {
    const r = await this.service.mine();
    const draft = await this.readDraft();
    if (!r.ok) {
      // without a connection one goes on with what the phone has
      if (r.code === 'network' && draft) {
        this.base = draft.base;
        this.set({ history: historyOf(draft.doc), status: 'offline', problem: r.message, recovered: true });
        this.later();
        return { ok: true, value: true };
      }
      return r;
    }
    const home = r.value;
    if (home) {
      const { doc, state, ...info } = home;
      this.base = info.version;
      this.saved = doc;
      if (draft && draft.base === info.version && JSON.stringify(draft.doc) !== JSON.stringify(doc)) {
        this.set({ history: commit(historyOf(doc), draft.doc), info, state, status: 'dirty', problem: null, recovered: true });
        this.later();
      } else {
        if (draft) await this.dropDraft();
        this.set({ history: historyOf(doc), info, state, status: 'saved', problem: null, recovered: false });
      }
      return { ok: true, value: true };
    }
    if (draft && draft.base === 0) {
      this.set({ history: historyOf(draft.doc), status: 'dirty', recovered: true });
      this.later();
      return { ok: true, value: true };
    }
    this.set({ history: null, info: null, status: 'none' });
    return { ok: true, value: false };
  }

  /** Begins with a plan: the first home, or a new one in place of the old (which stays in the versions and in undo). */
  start(doc: HomeDoc): void {
    if (this.view.history) return this.change(doc, null);
    this.set({ history: historyOf(doc), status: 'dirty' });
    this.touched();
  }

  /** `tag`: changes of the same tag in a row are one undo step (a drag). */
  change(doc: HomeDoc, tag: string | null = null): void {
    const h = this.view.history;
    if (!h || doc === h.now) return;
    this.set({ history: commit(h, doc, tag) });
    this.touched();
  }
  /** The finger was lifted: the next change is a step of its own. */
  settle(): void {
    if (this.view.history) this.set({ history: seal(this.view.history) });
  }
  undo(): void {
    this.step(undo);
  }
  redo(): void {
    this.step(redo);
  }
  private step(fn: (h: History<HomeDoc>) => History<HomeDoc>): void {
    const h = this.view.history;
    if (!h) return;
    const next = fn(h);
    if (next === h) return;
    this.set({ history: next });
    this.touched();
  }

  private touched(): void {
    if (this.view.status !== 'conflict') this.set({ status: this.doc === this.saved ? 'saved' : 'dirty', problem: null });
    if (this.draftTimer === null) {
      this.draftTimer = this.timers.set(() => {
        this.draftTimer = null;
        void this.writeDraft();
      }, DRAFT_MS);
    }
    this.later();
  }

  private later(ms = QUIET_MS): void {
    if (this.closed || this.view.status === 'conflict' || this.view.status === 'saved') return;
    if (this.saveTimer !== null) this.timers.clear(this.saveTimer);
    const now = this.timers.now();
    if (!this.dirtySince) this.dirtySince = now;
    const wait = ms === QUIET_MS ? Math.max(0, Math.min(ms, this.dirtySince + LONGEST_MS - now)) : ms;
    this.saveTimer = this.timers.set(() => {
      this.saveTimer = null;
      void this.save();
    }, wait);
  }

  /** Saves now; true when everything is on the server. `label` also keeps this state under a name. */
  async save(extra: { name?: string; label?: string } = {}): Promise<boolean> {
    if (this.running) {
      await this.running;
      if (this.doc === this.saved && !extra.label && !extra.name) return true;
    }
    this.running = this.push(extra).finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async push(extra: { name?: string; label?: string }): Promise<boolean> {
    const doc = this.doc;
    if (!doc) return false;
    if (doc === this.saved && !extra.label && !extra.name) return true;
    if (this.view.status === 'conflict') return false;
    if (this.saveTimer !== null) this.timers.clear(this.saveTimer);
    this.saveTimer = null;
    this.dirtySince = 0;
    this.set({ status: 'saving' });
    const r = await this.service.save(this.base, doc, extra);
    if (r.ok) {
      this.base = r.value.version;
      this.saved = doc;
      this.tries = 0;
      const info = this.view.info ? { ...this.view.info, version: r.value.version, name: r.value.name } : await this.readInfo();
      const more = this.doc !== doc;
      this.set({ info, status: more ? 'dirty' : 'saved', problem: null, recovered: false });
      if (more) {
        void this.writeDraft();
        this.later();
      } else await this.dropDraft();
      this.onSaved?.(r.value.version);
      return !more;
    }
    await this.writeDraft();
    if (r.code === 'conflict') {
      this.set({ status: 'conflict', problem: r.message });
    } else if (r.code === 'network' || r.code === 'rate_limited' || r.code === 'unknown') {
      this.set({ status: r.code === 'network' ? 'offline' : 'failed', problem: r.message });
      this.later(RETRY_MS[Math.min(this.tries++, RETRY_MS.length - 1)]!);
    } else this.set({ status: 'failed', problem: r.message });
    return false;
  }

  private async readInfo(): Promise<HomeInfo | null> {
    const r = await this.service.mine();
    if (!r.ok || !r.value) return null;
    const { doc: _doc, state: _state, ...info } = r.value;
    return info;
  }

  /** Two phones changed the home: go on with what is here, or with what is on the server. The other one stays in the versions or in undo. */
  async resolve(which: 'mine' | 'theirs'): Promise<boolean> {
    const r = await this.service.mine();
    const here = this.doc;
    if (!r.ok || !here) {
      if (!r.ok) this.set({ problem: r.message });
      return false;
    }
    if (!r.value) return false;
    const { doc, state, ...info } = r.value;
    this.base = info.version;
    this.saved = doc;
    if (which === 'theirs') {
      this.set({ history: commit(this.view.history!, doc), info, state, status: 'saved', problem: null });
      await this.dropDraft();
      return true;
    }
    this.set({ info, state, status: 'dirty', problem: null });
    return this.save();
  }

  patchInfo(change: Partial<HomeInfo>): void {
    if (this.view.info) this.set({ info: { ...this.view.info, ...change } });
  }

  // ---- what the phone keeps -------------------------------------------------------------------------------------------

  private async readDraft(): Promise<{ base: number; doc: HomeDoc } | null> {
    try {
      const v = JSON.parse((await this.shelf.getItem(this.key)) ?? 'null') as { base?: unknown; doc?: unknown } | null;
      const doc = v && normalizeDoc(v.doc);
      return doc && typeof v.base === 'number' ? { base: v.base, doc } : null;
    } catch {
      return null;
    }
  }
  private async writeDraft(): Promise<void> {
    const doc = this.doc;
    if (!doc || doc === this.saved) return;
    await this.shelf.setItem(this.key, JSON.stringify({ base: this.base, doc })).catch(() => {});
  }
  private dropDraft(): Promise<void> {
    if (this.draftTimer !== null) this.timers.clear(this.draftTimer);
    this.draftTimer = null;
    return this.shelf.removeItem(this.key).catch(() => {});
  }

  /** The editor closes: the last changes go out, and stay on the phone when they do not arrive. */
  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    if (this.saveTimer !== null) this.timers.clear(this.saveTimer);
    if (this.draftTimer !== null) this.timers.clear(this.draftTimer);
    await this.writeDraft();
    if (this.doc && this.doc !== this.saved) await this.save();
  }
}
