import { PIECES, sizeOf } from '../engine/catalog.ts';
import * as edit from '../engine/edit.ts';
import { dist, inside, mm, round } from '../engine/geom.ts';
import { outsideFloor } from '../engine/ground.ts';
import { isDoor, openingOf } from '../engine/openings.ts';
import { onFloor, pick, type Hit, type HitKind } from '../engine/pick.ts';
import { plansOf, roomAt, type Plan, type Room } from '../engine/plan.ts';
import { newItem, snapItem, snapPoint, wallNear } from '../engine/snap.ts';
import { flightOf } from '../engine/stairs.ts';
import { elevation, type Finish, type HomeDoc, type Id, type Item, type Part, type Pt } from '../engine/types.ts';
import { NOTHING, START, type DocPort, type EditorState, type Tool } from './editorState.ts';
import { loop, measure, NO_MARKS, type Label, type Line, type Marks } from './marks.ts';
import { Rig } from './rig.ts';

const ROOM_ITEMS: readonly HitKind[] = ['item', 'opening', 'stair', 'wall', 'area', 'room', 'ground', 'roof'];
const WHITE = '#ffffff';
/** Metres a finger must travel before a thing follows it (a tap is no move). */
const SLACK = 6;
/** ms after the last step of a slider until it counts as let go. */
const REST = 220;

type Drag =
  | { t: 'view' }
  | { t: 'items'; one: boolean; ids: Id[]; from: HomeDoc; grab: Pt; lead: Item; at: Pt }
  | { t: 'turn'; ids: Id[]; from: HomeDoc; mid: Pt; start: number }
  | { t: 'wall'; id: Id; from: HomeDoc; grab: Pt }
  | { t: 'corner'; from: HomeDoc; corner: Pt; l: number }
  | { t: 'opening'; id: Id; from: HomeDoc }
  | { t: 'part'; id: Id; from: HomeDoc; grab: Pt }
  | { t: 'edge'; id: Id; from: HomeDoc; i: number }
  | { t: 'draw'; a: Pt; b: Pt };

/** The height a level's floor is drawn at. */
const floorOf = (doc: HomeDoc, l: number) => elevation(doc, l);

/**
 * The editor's hands: turns fingers into changes of the document. Knows nothing of screens or of three.js: it is given positions on the picture and
 * answers with a new document, what is chosen, and the lines and measures to draw. Everything here is tested without a phone.
 */
export class EditorController {
  readonly rig = new Rig();
  state: EditorState = START;
  marks: Marks = NO_MARKS;
  /** Something could not be done (told once): no wall for a door, too many pieces ... */
  onNotice: ((what: 'needs_wall' | 'no_fit' | 'full' | 'needs_level') => void) | null = null;
  /** How high walls are drawn now (cut down or not). */
  wallTop: ((id: Id, full: number) => number) | null = null;
  private readonly port: DocPort;
  private readonly listeners = new Set<() => void>();
  private drag: Drag | null = null;
  private startAt: { x: number; y: number; moved: boolean } | null = null;
  private lastDoc: HomeDoc | null = null;
  private lastPlans: Plan[] = [];
  private guides: Line[] = [];
  /** The document as the finger holds it: seen by the picture at once, handed on (saved, one step of undo) when it is let go. */
  private held: { doc: HomeDoc; tag: string | null } | null = null;
  /** Until then a slider or a stepper counts as being moved. */
  private busyUntil = 0;

  constructor(port: DocPort) {
    this.port = port;
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  get = (): EditorState => this.state;
  set(change: Partial<EditorState>): void {
    // what is done to another thing is another step to undo
    if (change.choice && change.choice !== this.state.choice && !this.drag) this.port.settle();
    this.state = { ...this.state, ...change };
    this.redraw();
    for (const l of [...this.listeners]) l();
  }
  get doc(): HomeDoc {
    return this.held?.doc ?? this.port.doc!;
  }
  /** Something is being changed right now: long work (the light) waits. */
  isLive(now: number): boolean {
    return !!this.held || now < this.busyUntil;
  }
  get plans(): Plan[] {
    const d = this.doc;
    if (d !== this.lastDoc) {
      const o = this.lastDoc;
      if (!o || o.walls !== d.walls || o.openings !== d.openings || o.rooms !== d.rooms || o.levels !== d.levels) this.lastPlans = plansOf(d);
      this.lastDoc = d;
    }
    return this.lastPlans;
  }
  private change(doc: HomeDoc, tag: string | null = null): void {
    if (doc === this.doc) return;
    const d = this.drag;
    if (d && d.t !== 'view' && d.t !== 'draw') this.held = { doc, tag };
    else {
      this.port.change(doc, tag);
      if (tag) this.busyUntil = performance.now() + REST;
    }
    this.redraw();
  }

  /** What the finger held becomes the document. */
  letGo(): void {
    const h = this.held;
    this.held = null;
    if (h) this.port.change(h.doc, h.tag);
    this.port.settle();
  }

  // ---- views -----------------------------------------------------------------------------------------------------------

  /** Shows the whole plot, or the floor that is being worked on. */
  frame(): void {
    const d = this.doc;
    this.rig.reach = Math.max(d.plot.w, d.plot.d) / 2;
    const s = this.state;
    const o = this.plans[s.whole ? 0 : s.level]?.outlines.flat() ?? [];
    const xs = o.map((p) => p[0]);
    const zs = o.map((p) => p[1]);
    const [x0, x1, z0, z1] = o.length ? [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] : [-d.plot.w / 3, d.plot.w / 3, -d.plot.d / 3, d.plot.d / 3];
    const r = Math.hypot(x1 - x0, z1 - z0) / 2;
    const y = s.whole ? floorOf(d, d.levels.length) * 0.35 : floorOf(d, s.level);
    this.rig.frame((x0 + x1) / 2, y, (z0 + z1) / 2, r * (s.whole ? 1.25 : 1.08), s.camera === 'top' ? {} : { tilt: s.whole ? 0.34 : 0.92 });
  }
  /** Goes to a level and lays it open. */
  goLevel(level: number, whole = false): void {
    const l = Math.max(0, Math.min(this.doc.levels.length - 1, level));
    this.set({ level: l, whole, choice: NOTHING, tool: whole ? null : this.state.tool });
    this.rig.goal = { ...this.rig.goal, y: whole ? floorOf(this.doc, this.doc.levels.length) * 0.35 : floorOf(this.doc, l) };
    if (!whole && this.rig.mode === 'orbit' && this.rig.goal.tilt < 0.6) this.rig.goal = { ...this.rig.goal, tilt: 0.85 };
  }
  setCamera(m: EditorState['camera']): void {
    if (m === 'top' && this.state.whole) this.goLevel(this.state.level);
    this.rig.setMode(m);
    this.set({ camera: m });
  }
  setTool(tool: Tool | null): void {
    if (tool && tool.t !== 'paint' && this.state.whole) this.goLevel(this.state.level);
    this.set({ tool, choice: tool ? NOTHING : this.state.choice, many: false });
  }

  // ---- what lies under a finger ----------------------------------------------------------------------------------------

  private at(px: number, py: number, only: readonly HitKind[] = ROOM_ITEMS): Hit | null {
    const { o, d } = this.rig.ray(px, py);
    const s = this.state;
    return pick(this.doc, this.plans, o, d, { level: s.whole ? null : s.level, only, wallTop: this.wallTop ?? undefined, outside: (x, z) => outsideFloor(this.doc, x, z) });
  }
  /** The point of the floor being worked on. */
  ground(px: number, py: number, y = floorOf(this.doc, this.state.level)): Pt | null {
    const { o, d } = this.rig.ray(px, py);
    const p = onFloor(o, d, y);
    if (!p) return null;
    const w = this.doc.plot.w / 2;
    const h = this.doc.plot.d / 2;
    return [Math.max(-w, Math.min(w, p[0])), Math.max(-h, Math.min(h, p[1]))];
  }

  private chosen(): { part: Part; value: { id: Id; l?: number } } | null {
    const id = this.state.choice.ids[0];
    return id ? (edit.findPart(this.doc, id) as { part: Part; value: { id: Id; l?: number } } | null) : null;
  }
  get chosenItems(): Item[] {
    const ids = new Set(this.state.choice.ids);
    return this.doc.items.filter((i) => ids.has(i.id));
  }
  get chosenRoom(): Room | null {
    const r = this.state.choice.room;
    return r ? roomAt(this.plans[r.level], r.x, r.z) : null;
  }

  // ---- fingers ---------------------------------------------------------------------------------------------------------

  begin(px: number, py: number): void {
    this.startAt = { x: px, y: py, moved: false };
    this.drag = this.grab(px, py);
  }

  private grab(px: number, py: number): Drag {
    const s = this.state;
    const d = this.doc;
    const tool = s.tool;
    if (tool?.t === 'wall' || tool?.t === 'room' || tool?.t === 'area') {
      const p = this.ground(px, py);
      if (!p) return { t: 'view' };
      const q = snapPoint(d, s.level, p[0], p[1], { grid: s.grid });
      return { t: 'draw', a: [q.x, q.z], b: [q.x, q.z] };
    }
    if (tool) return { t: 'view' };
    const sel = this.chosen();
    if (!sel) return { t: 'view' };
    const p = this.ground(px, py);
    const items = this.chosenItems;
    if (items.length) {
      const m = this.middle(items);
      if (p && dist(p[0], p[1], m.x, m.z) > m.r * 0.86 && dist(p[0], p[1], m.x, m.z) < m.r * 1.22) return { t: 'turn', ids: edit.withLoad(d, items.map((i) => i.id)), from: d, mid: [m.x, m.z], start: Math.atan2(p[1] - m.z, p[0] - m.x) };
      const hit = this.at(px, py);
      const lead = items.find((i) => i.id === hit?.id) ?? (p && items.find((i) => inside(edit.footprint(i, 0.12), p[0], p[1])));
      if (!lead) return { t: 'view' };
      const g = this.ground(px, py, floorOf(d, lead.l) + lead.y);
      return g ? { t: 'items', one: items.length === 1, ids: edit.withLoad(d, items.map((i) => i.id)), from: d, grab: g, lead, at: [lead.x, lead.z] } : { t: 'view' };
    }
    if (!p) return { t: 'view' };
    if (sel.part === 'walls') {
      const w = d.walls.find((v) => v.id === sel.value.id)!;
      const finger = Math.max(0.35, this.rig.now.far * 0.03);
      for (const c of [[w.ax, w.az], [w.bx, w.bz]] as Pt[]) if (dist(c[0], c[1], p[0], p[1]) < finger) return { t: 'corner', from: d, corner: c, l: w.l };
      if (this.at(px, py)?.id === w.id || inside(this.strip(w, 0.25), p[0], p[1])) return { t: 'wall', id: w.id, from: d, grab: p };
    } else if (sel.part === 'openings') {
      const hit = this.at(px, py);
      if (hit?.id === sel.value.id || this.nearOpening(sel.value.id, p)) return { t: 'opening', id: sel.value.id, from: d };
    } else if (sel.part === 'areas') {
      const a = d.areas.find((v) => v.id === sel.value.id)!;
      const finger = Math.max(0.3, this.rig.now.far * 0.025);
      const i = a.pts.findIndex((c) => dist(c[0], c[1], p[0], p[1]) < finger);
      if (i >= 0) return { t: 'edge', id: a.id, from: d, i };
      if (inside(a.pts, p[0], p[1])) return { t: 'part', id: a.id, from: d, grab: p };
    } else if (sel.part === 'stairs') {
      const f = flightOf(d.stairs.find((v) => v.id === sel.value.id)!, d).rect;
      if (p[0] > f.x0 - 0.3 && p[0] < f.x1 + 0.3 && p[1] > f.z0 - 0.3 && p[1] < f.z1 + 0.3) return { t: 'part', id: sel.value.id, from: d, grab: p };
    }
    return { t: 'view' };
  }

  /** One finger moved to (px, py), by (dx, dy) since the last call. */
  move(px: number, py: number, dx: number, dy: number): void {
    const g = this.drag;
    const from = this.startAt;
    if (!g || !from) return;
    if (!from.moved && Math.hypot(px - from.x, py - from.y) > SLACK) from.moved = true;
    if (g.t === 'view') return this.rig.orbit(dx, dy);
    if (!from.moved) return;
    const s = this.state;
    if (g.t === 'items') {
      const p = this.ground(px, py, floorOf(this.doc, g.lead.l) + g.lead.y);
      if (!p) return;
      this.guides = [];
      if (g.one) {
        const x = g.at[0] + p[0] - g.grab[0];
        const z = g.at[1] + p[1] - g.grab[1];
        const n = snapItem(g.from, this.plansFor(g.from)[g.lead.l]!, g.lead, x, z, s.grid);
        // what stands on it goes along
        let d = edit.move(g.from, g.ids, n.x - g.lead.x, n.z - g.lead.z, n.y - g.lead.y);
        const turned = n.r - g.lead.r;
        if (Math.abs(turned) > 0.01) d = edit.rotate(d, g.ids, turned);
        this.guides = n.guides.map((q) => this.line(q.a, q.b, 'guide'));
        this.change(d, 'drag');
      } else {
        const step = (v: number) => (s.grid ? round(v, s.grid) : v);
        this.change(edit.move(g.from, g.ids, step(p[0] - g.grab[0]), step(p[1] - g.grab[1])), 'drag');
      }
    } else if (g.t === 'turn') {
      const p = this.ground(px, py);
      if (!p) return;
      let deg = (-(Math.atan2(p[1] - g.mid[1], p[0] - g.mid[0]) - g.start) * 180) / Math.PI;
      const lead = g.from.items.find((i) => i.id === g.ids[0])!;
      // quarter and eighth turns catch the finger
      const to = lead.r + deg;
      const near = Math.round(to / 45) * 45;
      deg = (Math.abs(to - near) < 5 ? near : Math.round(to)) - lead.r;
      this.change(edit.rotate(g.from, g.ids, deg), 'turn');
    } else if (g.t === 'wall') {
      const p = this.ground(px, py);
      if (!p) return;
      const step = (v: number) => (s.grid ? round(v, s.grid) : v);
      this.change(edit.refit(edit.moveWall(g.from, g.id, step(p[0] - g.grab[0]), step(p[1] - g.grab[1]))), 'wall');
    } else if (g.t === 'corner') {
      const p = this.ground(px, py);
      if (!p) return;
      const q = snapPoint(g.from, g.l, p[0], p[1], { grid: s.grid, skip: [g.corner] });
      this.guides = q.guides.map((v) => this.line(v.a, v.b, 'guide'));
      this.change(edit.refit(edit.moveCorner(g.from, g.l, g.corner, [q.x, q.z])), 'wall');
    } else if (g.t === 'opening') {
      const p = this.ground(px, py);
      const o = g.from.openings.find((v) => v.id === g.id);
      const near = p && o && wallNear(this.plansFor(g.from)[s.level]!, p[0], p[1], 1.6);
      if (!p || !o || !near) return;
      const w = near.side.wall;
      const L = dist(w.ax, w.az, w.bx, w.bz) || 1;
      let at = ((p[0] - w.ax) * (w.bx - w.ax) + (p[1] - w.az) * (w.bz - w.az)) / L;
      if (s.grid) at = round(at, s.grid);
      this.change(edit.setOpening(g.from, g.id, { w: w.id, at }), 'opening');
    } else if (g.t === 'part') {
      const p = this.ground(px, py);
      if (!p) return;
      const step = (v: number) => (s.grid ? round(v, s.grid) : v);
      this.change(edit.move(g.from, [g.id], step(p[0] - g.grab[0]), step(p[1] - g.grab[1])), 'part');
    } else if (g.t === 'edge') {
      const p = this.ground(px, py);
      const a = g.from.areas.find((v) => v.id === g.id);
      if (!p || !a) return;
      const q = snapPoint(g.from, a.l, p[0], p[1], { grid: s.grid });
      const to: Pt = [mm(q.x), mm(q.z)];
      const old = a.pts[g.i]!;
      const n = a.pts.length;
      // corners of a rectangle keep it a rectangle
      const box = n === 4 && a.pts.every((c, i) => Math.abs(c[0] - a.pts[(i + 1) % 4]![0]) < 0.01 || Math.abs(c[1] - a.pts[(i + 1) % 4]![1]) < 0.01);
      const pts = a.pts.map((c, i): Pt => (i === g.i ? to : box ? [Math.abs(c[0] - old[0]) < 0.01 ? to[0] : c[0], Math.abs(c[1] - old[1]) < 0.01 ? to[1] : c[1]] : c));
      this.change(edit.patch(g.from, 'areas', g.id, { pts }), 'part');
    } else if (g.t === 'draw') {
      const p = this.ground(px, py);
      if (!p) return;
      const straight = s.tool?.t === 'wall';
      const q = snapPoint(this.doc, s.level, p[0], p[1], { grid: s.grid, from: straight ? g.a : undefined });
      this.guides = q.guides.map((v) => this.line(v.a, v.b, 'guide'));
      g.b = [q.x, q.z];
      this.redraw();
    }
  }

  slide(dx: number, dy: number): void {
    this.rig.slide(dx, dy);
  }
  zoom(ratio: number): void {
    this.rig.zoom(ratio);
  }

  end(): void {
    const g = this.drag;
    const moved = this.startAt?.moved ?? false;
    this.drag = null;
    this.startAt = null;
    this.guides = [];
    if (g?.t === 'draw' && moved) this.finishDraw(g.a, g.b);
    else if (g && g.t !== 'view') this.letGo();
    this.redraw();
  }

  /** The gesture became something else (a second finger): what it changed so far stays, nothing is drawn. */
  cancel(): void {
    if (this.drag && this.drag.t !== 'view' && this.drag.t !== 'draw') this.letGo();
    this.drag = null;
    this.guides = [];
    this.redraw();
  }

  private finishDraw(a: Pt, b: Pt): void {
    const s = this.state;
    const d = this.doc;
    const tool = s.tool;
    if (tool?.t === 'wall') {
      if (dist(a[0], a[1], b[0], b[1]) < 0.3) return;
      const next = edit.addWall(d, s.level, a, b, this.wallStyle(tool.k));
      if (next === d) this.onNotice?.('full');
      this.change(next);
      return;
    }
    const r = { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], b[1]), z1: Math.max(a[1], b[1]) };
    if (r.x1 - r.x0 < 0.6 || r.z1 - r.z0 < 0.6) return;
    if (tool?.t === 'room') {
      const next = edit.addRoom(d, s.level, r, tool.use, this.wallStyle('wall'));
      if (next === d) return this.onNotice?.('full');
      this.change(next);
      const room = roomAt(this.plans[s.level], (r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2);
      if (room) this.set({ choice: { ids: [], room: { level: s.level, x: room.mid[0], z: room.mid[1] } } });
    } else if (tool?.t === 'area') {
      const next = edit.addArea(d, s.level, tool.k, [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]], areaFinish(tool.k));
      if (!next.id) return this.onNotice?.('full');
      this.change(next.doc);
      this.set({ tool: null, choice: { ids: [next.id], room: null } });
    }
  }

  /** New walls look like the ones that are there. */
  wallStyle(k: edit.WallStyle['k']): edit.WallStyle {
    const like = this.doc.walls.find((w) => w.k === k && w.l === this.state.level) ?? this.doc.walls.find((w) => w.k === k);
    if (like) return { t: like.t, h: like.h, k, fa: like.fa, fb: like.fb };
    const f = (s: string, c = WHITE): Finish => ({ s, c });
    const d: Record<edit.WallStyle['k'], [number, number, Finish]> = { wall: [0.2, 0, f('paint', '#f6f1e7')], glass: [0.08, 0, f('glass')], low: [0.2, 1, f('stucco')], fence: [0.06, 1.2, f('oak')], rail: [0.04, 1.05, f('blackmetal', '#1b1b1d')], hedge: [0.5, 1.4, f('hedge')] };
    const [t, h, fin] = d[k];
    return { t, h, k, fa: fin, fb: fin };
  }

  // ---- a tap -----------------------------------------------------------------------------------------------------------

  tap(px: number, py: number): void {
    const s = this.state;
    const tool = s.tool;
    if (tool) return this.use(tool, px, py);
    const hit = this.at(px, py);
    if (!hit || hit.kind === 'ground' || hit.kind === 'roof') {
      // the ground is not a thing; on the whole house the roof is
      const id = hit?.kind === 'roof' ? hit.id : null;
      return this.set({ choice: id ? { ids: [id], room: null } : NOTHING });
    }
    if (hit.kind === 'room') {
      if (s.many && s.choice.ids.length) return;
      const same = s.choice.room && this.chosenRoom === hit.room;
      if (s.whole) this.goLevel(hit.level);
      return this.set({ choice: same || !hit.room ? NOTHING : { ids: [], room: { level: hit.level, x: hit.room.mid[0], z: hit.room.mid[1] } } });
    }
    this.choose(hit.id!, hit);
  }

  choose(id: Id, hit?: Pick<Hit, 'level'>): void {
    const s = this.state;
    if (s.whole && hit) this.goLevel(hit.level);
    const isItem = this.doc.items.some((i) => i.id === id);
    const had = this.chosenItems.map((i) => i.id);
    let ids: readonly Id[] = [id];
    if (s.many && isItem && had.length) ids = had.includes(id) ? had.filter((x) => x !== id) : [...had, id];
    this.set({ choice: { ids, room: null } });
  }

  private use(tool: Tool, px: number, py: number): void {
    const s = this.state;
    const d = this.doc;
    if (tool.t === 'piece') {
      const p = this.ground(px, py);
      if (p) this.place(tool.k, p[0], p[1]);
    } else if (tool.t === 'opening') {
      const p = this.ground(px, py);
      const hit = this.at(px, py, ['wall', 'opening']);
      const near = p && wallNear(this.plans[s.level]!, hit?.kind === 'wall' ? hit.x : p[0], hit?.kind === 'wall' ? hit.z : p[1], 1.2);
      if (!p || !near) return this.onNotice?.('needs_wall');
      const w = near.side.wall;
      const L = dist(w.ax, w.az, w.bx, w.bz) || 1;
      const at = ((near.x - w.ax) * (w.bx - w.ax) + (near.z - w.az) * (w.bz - w.az)) / L;
      const like = d.openings.find((o) => openingOf(o).group === openingOf({ k: tool.k }).group);
      const r = edit.addOpening(d, w.id, tool.k, at, like?.f ?? isDoor({ k: tool.k }) ? { s: 'oak', c: WHITE } : { s: 'blackmetal', c: '#1b1b1d' });
      if (!r.id) return this.onNotice?.('no_fit');
      this.change(r.doc);
      this.set({ choice: { ids: [r.id], room: null }, tool: null });
    } else if (tool.t === 'stair') {
      if (s.level >= d.levels.length - 1) return this.onNotice?.('needs_level');
      const p = this.ground(px, py);
      if (!p) return;
      const r = edit.addStair(d, s.level, round(p[0], s.grid || 0.01), round(p[1], s.grid || 0.01));
      if (!r.id) return this.onNotice?.('full');
      this.change(r.doc);
      this.set({ choice: { ids: [r.id], room: null }, tool: null });
    } else if (tool.t === 'paint') this.paint(px, py, tool.f, tool.wide);
    else if (tool.t === 'wall') {
      // a tap on a wall while drawing chooses it
      const hit = this.at(px, py, ['wall', 'room', 'ground']);
      if (hit?.kind === 'wall') this.set({ tool: null, choice: { ids: [hit.id!], room: null } });
    }
  }

  private paint(px: number, py: number, f: Finish, wide: boolean): void {
    const hit = this.at(px, py);
    if (!hit) return;
    const d = this.doc;
    if (hit.kind === 'wall') {
      const w = d.walls.find((v) => v.id === hit.id)!;
      const plan = this.plans[w.l]!;
      const side = plan.sides.find((q) => q.wall.id === w.id && q.a === (hit.a ?? true));
      if (wide && side && w.k === 'wall') return this.change(side.room >= 0 ? edit.paintRoom(d, plan, plan.rooms[side.room]!, f) : edit.paintOutside(d, this.plans, f));
      const both = w.k !== 'wall';
      return this.change(edit.patch(d, 'walls', w.id, both ? { fa: f, fb: f } : hit.a ? { fa: f } : { fb: f }));
    }
    if (hit.kind === 'room' && hit.room) return this.change(edit.setRoom(d, hit.room, { floor: f }));
    if (hit.kind === 'ground') return this.change(edit.setPlot(d, { f }));
    if (hit.kind === 'item') {
      const i = d.items.find((v) => v.id === hit.id)!;
      const slots = Object.keys(PIECES[i.k]!.slots);
      // the largest part of a piece is the first one of its list
      if (slots.length && !PIECES[i.k]!.pics) return this.change(edit.setItemFinish(d, [i.id], slots[0]!, f));
      return this.choose(i.id, hit);
    }
    if (hit.kind === 'opening') return this.change(edit.setOpening(d, hit.id!, { f }));
    const part = ({ stair: 'stairs', roof: 'roofs', area: 'areas' } as const)[hit.kind as 'stair' | 'roof' | 'area'];
    if (hit.kind === 'roof') {
      const roofs = d.roofs.map((r) => ({ ...r, f }));
      return this.change({ ...d, roofs });
    }
    if (part) this.change(edit.patch(d, part, hit.id!, { f }));
  }

  // ---- commands ----------------------------------------------------------------------------------------------------------

  /** Puts a new piece down: at a point, or in the middle of what is seen. */
  place(k: string, x = this.rig.goal.x, z = this.rig.goal.z): Id | null {
    if (this.state.whole) this.goLevel(this.state.level);
    const s = this.state;
    const d = this.doc;
    const plan = this.plans[s.level]!;
    let i = { ...newItem(k, s.level, x, z, d.levels[s.level]!), id: 'new' };
    let best = snapItem(d, plan, i, x, z, s.grid);
    if (PIECES[k]!.place === 'floor') {
      // not into something else: the nearest free place around the point
      search: for (let r = 0; r <= 3.2; r += 0.4) {
        for (let a = 0; a < (r ? 8 : 1); a++) {
          const t = snapItem(d, plan, i, x + Math.cos((a * Math.PI) / 4) * r, z + Math.sin((a * Math.PI) / 4) * r, s.grid);
          if (!edit.collides(d, t)) {
            best = t;
            break search;
          }
        }
      }
    }
    const { guides: _g, id: _i, ...item } = best;
    i = { ...item, id: 'new' };
    const r = edit.addItem(d, item);
    if (!r.id) {
      this.onNotice?.('full');
      return null;
    }
    this.change(r.doc);
    this.set({ choice: { ids: [r.id], room: null }, tool: null });
    return r.id;
  }

  remove(): void {
    const ids = this.state.choice.ids;
    if (!ids.length) return;
    this.change(edit.remove(this.doc, ids));
    this.set({ choice: NOTHING });
  }
  copy(): void {
    const ids = this.chosenItems.map((i) => i.id);
    if (!ids.length) return;
    const r = edit.duplicate(this.doc, ids);
    if (!r.ids.length) return this.onNotice?.('full');
    this.change(r.doc);
    this.set({ choice: { ids: r.ids, room: null } });
  }
  turn(deg: number): void {
    const s = this.chosen();
    if (!s) return;
    if (s.part === 'stairs') {
      const v = this.doc.stairs.find((q) => q.id === s.value.id)!;
      return this.change(edit.patch(this.doc, 'stairs', v.id, { r: (v.r + (deg > 0 ? 1 : 3)) % 4 }));
    }
    if (s.part === 'openings') {
      const o = this.doc.openings.find((q) => q.id === s.value.id)!;
      return this.change(edit.setOpening(this.doc, o.id, { flip: ((o.flip ?? 0) + 1) % 4 }));
    }
    this.change(edit.rotate(this.doc, edit.withLoad(this.doc, this.state.choice.ids), deg));
  }
  scale(to: number, tag: string | null = 'scale'): void {
    const ids = new Set(this.chosenItems.map((i) => i.id));
    const v = Math.min(2, Math.max(0.5, mm(to)));
    this.change({ ...this.doc, items: this.doc.items.map((i) => (ids.has(i.id) ? { ...i, s: v } : i)) }, tag);
  }
  /** Steps of a centimetre and finer: along the axes of the plot. */
  nudge(dx: number, dz: number, dy = 0): void {
    this.change(edit.move(this.doc, edit.withLoad(this.doc, this.state.choice.ids), dx, dz, dy), 'nudge');
  }
  /** Any change of the chosen part. */
  patch(part: Part, id: Id, change: object, tag: string | null = null): void {
    this.change(edit.patch(this.doc, part, id, change), tag);
  }
  apply(fn: (d: HomeDoc, plans: Plan[]) => HomeDoc, tag: string | null = null): void {
    this.change(fn(this.doc, this.plans), tag);
  }

  // ---- lines and measures ------------------------------------------------------------------------------------------------

  private plansCache = new WeakMap<HomeDoc, Plan[]>();
  private plansFor(d: HomeDoc): Plan[] {
    if (d === this.lastDoc) return this.lastPlans;
    let p = this.plansCache.get(d);
    if (!p) this.plansCache.set(d, (p = plansOf(d)));
    return p;
  }
  private line(a: Pt, b: Pt, tone: Line['tone'], y = floorOf(this.doc, this.state.level) + 0.03): Line {
    return { a: [a[0], y, a[1]], b: [b[0], y, b[1]], tone };
  }
  private strip(w: { ax: number; az: number; bx: number; bz: number; t: number }, grow = 0): Pt[] {
    const L = dist(w.ax, w.az, w.bx, w.bz) || 1;
    const nx = ((-(w.bz - w.az) / L) * (w.t + grow)) / 2;
    const nz = (((w.bx - w.ax) / L) * (w.t + grow)) / 2;
    return [[w.ax + nx, w.az + nz], [w.bx + nx, w.bz + nz], [w.bx - nx, w.bz - nz], [w.ax - nx, w.az - nz]];
  }
  private nearOpening(id: Id, p: Pt): boolean {
    const o = this.doc.openings.find((v) => v.id === id);
    const w = o && this.doc.walls.find((v) => v.id === o.w);
    if (!o || !w) return false;
    const L = dist(w.ax, w.az, w.bx, w.bz) || 1;
    return dist(w.ax + ((w.bx - w.ax) * o.at) / L, w.az + ((w.bz - w.az) * o.at) / L, p[0], p[1]) < o.sw / 2 + 0.35;
  }
  private middle(items: readonly Item[]): { x: number; z: number; r: number } {
    const pts = items.flatMap((i) => edit.footprint(i));
    const xs = pts.map((p) => p[0]);
    const zs = pts.map((p) => p[1]);
    const x = (Math.min(...xs) + Math.max(...xs)) / 2;
    const z = (Math.min(...zs) + Math.max(...zs)) / 2;
    return { x, z, r: Math.max(0.55, ...pts.map((p) => dist(p[0], p[1], x, z))) + 0.28 };
  }

  /** The document was changed by somebody else (undo, another version): what no longer exists is let go of. */
  refresh(): void {
    this.held = null;
    this.drag = null;
    const s = this.state;
    const d = this.doc;
    const ids = s.choice.ids.filter((id) => edit.findPart(d, id));
    this.set({ level: Math.min(s.level, d.levels.length - 1), choice: { ids, room: this.chosenRoom ? s.choice.room : null } });
  }

  redraw(): void {
    if (!this.port.doc) return;
    const d = this.doc;
    const s = this.state;
    const y = floorOf(d, s.level) + 0.03;
    const lines: Line[] = [...this.guides];
    const labels: Label[] = [];
    let ring: Marks['ring'] = null;
    const g = this.drag;
    if (g?.t === 'draw' && s.tool) {
      if (s.tool.t === 'wall') {
        lines.push(...loop(this.strip({ ax: g.a[0], az: g.a[1], bx: g.b[0], bz: g.b[1], t: this.wallStyle(s.tool.k).t }), y, 'main'));
        labels.push(measure('draw', g.a, g.b, y));
      } else {
        const c: Pt[] = [g.a, [g.b[0], g.a[1]], g.b, [g.a[0], g.b[1]]];
        lines.push(...loop(c, y, 'main'));
        labels.push(measure('w', c[0]!, c[1]!, y), measure('d', c[1]!, c[2]!, y));
        labels.push({ id: 'area', x: (g.a[0] + g.b[0]) / 2, y, z: (g.a[1] + g.b[1]) / 2, value: Math.abs((g.b[0] - g.a[0]) * (g.b[1] - g.a[1])), unit: 'm2', tone: 'soft' });
      }
      this.marks = { lines, labels, ring };
      return;
    }
    const sel = this.chosen();
    const items = this.chosenItems;
    if (items.length) {
      for (const i of items) lines.push(...loop(edit.footprint(i, 0.02), floorOf(d, i.l) + i.y + (PIECES[i.k]!.min[1] * i.s) + 0.02, edit.collides(d, i) && PIECES[i.k]!.place === 'floor' ? 'bad' : 'main'));
      const m = this.middle(items);
      const base = floorOf(d, items[0]!.l) + 0.03;
      ring = { x: m.x, y: base, z: m.z, r: m.r };
      if (g?.t === 'turn') labels.push({ id: 'deg', x: m.x, y: base + 0.6, z: m.z, value: ((Math.round(items[0]!.r) % 360) + 360) % 360, unit: 'deg', tone: 'main' });
      else if (s.measures && items.length === 1) labels.push(...this.gaps(items[0]!, base));
    } else if (sel?.part === 'walls') {
      const w = d.walls.find((v) => v.id === sel.value.id)!;
      const top = floorOf(d, w.l) + (w.h || d.levels[w.l]!);
      const f = this.strip(w, 0.03);
      const cut = Math.min(top, floorOf(d, w.l) + (this.wallTop?.(w.id, top) ?? top)) + 0.02;
      lines.push(...loop(f, y, 'main'), ...loop(f, cut, 'main'));
      labels.push(measure('len', [w.ax, w.az], [w.bx, w.bz], cut + 0.15));
    } else if (sel?.part === 'openings') {
      const o = d.openings.find((v) => v.id === sel.value.id)!;
      const w = d.walls.find((v) => v.id === o.w);
      if (w) {
        const L = dist(w.ax, w.az, w.bx, w.bz) || 1;
        const ux = (w.bx - w.ax) / L;
        const uz = (w.bz - w.az) / L;
        const p = (t: number): Pt => [w.ax + ux * t, w.az + uz * t];
        const [a, b] = [p(o.at - o.sw / 2), p(o.at + o.sw / 2)];
        const fy = floorOf(d, w.l);
        for (const h of [o.y, o.y + o.sh]) lines.push(...loop(this.strip({ ax: a[0], az: a[1], bx: b[0], bz: b[1], t: w.t }, 0.05), fy + h, 'main'));
        for (const c of [a, b]) lines.push({ a: [c[0], fy + o.y, c[1]], b: [c[0], fy + o.y + o.sh, c[1]], tone: 'main' });
        labels.push({ ...measure('w', a, b, fy + o.y + o.sh + 0.2) });
        if (s.measures) {
          const side = this.plans[w.l]!.sides.find((q) => q.wall.id === w.id);
          if (side) labels.push(measure('l', p(Math.min(side.s0, side.s1)), a, y, 'soft'), measure('r', b, p(Math.max(side.s0, side.s1)), y, 'soft'));
        }
      }
    } else if (sel?.part === 'areas') {
      const a = d.areas.find((v) => v.id === sel.value.id)!;
      lines.push(...loop(a.pts, y, 'main'));
      a.pts.forEach((p, i) => labels.push(measure(`e${i}`, p, a.pts[(i + 1) % a.pts.length]!, y, 'soft')));
    } else if (sel?.part === 'stairs') {
      const f = flightOf(d.stairs.find((v) => v.id === sel.value.id)!, d).rect;
      const c: Pt[] = [[f.x0, f.z0], [f.x1, f.z0], [f.x1, f.z1], [f.x0, f.z1]];
      lines.push(...loop(c, y, 'main'));
      labels.push(measure('w', c[0]!, c[1]!, y, 'soft'), measure('d', c[1]!, c[2]!, y, 'soft'));
    } else if (sel?.part === 'roofs') {
      const r = d.roofs.find((v) => v.id === sel.value.id)!;
      const ry = floorOf(d, r.l) + d.levels[r.l]! + 0.3;
      lines.push(...loop([[r.x - r.w / 2, r.z - r.d / 2], [r.x + r.w / 2, r.z - r.d / 2], [r.x + r.w / 2, r.z + r.d / 2], [r.x - r.w / 2, r.z + r.d / 2]], ry, 'main'));
    }
    const room = this.chosenRoom;
    if (room) {
      const ry = floorOf(d, room.level) + 0.04;
      lines.push(...loop(room.poly, ry, 'main'));
      if (s.measures) room.poly.forEach((p, i) => labels.push(measure(`e${i}`, p, room.poly[(i + 1) % room.poly.length]!, ry, 'soft')));
    }
    if (s.measures && !s.whole && (s.camera === 'top' || s.panel === 'build' || room)) {
      for (const r of this.plans[s.level]?.rooms ?? []) if (r.area > 1.5) labels.push({ id: `r${r.no}`, x: r.mid[0], y: floorOf(d, r.level) + 0.05, z: r.mid[1], value: r.area, unit: 'm2', tone: 'name', name: r.info?.use ?? 'room' });
    }
    this.marks = { lines, labels: labels.filter((l) => l.unit !== 'm' || l.value > 0.12), ring };
  }

  /** Free distance from a piece to the walls around it, in the four directions it stands in. */
  private gaps(i: Item, y: number): Label[] {
    const plan = this.plans[i.l]!;
    const room = roomAt(plan, i.x, i.z);
    if (!room || PIECES[i.k]!.place === 'top') return [];
    const [w, , dep] = sizeOf(i);
    const a = (i.r * Math.PI) / 180;
    const out: Label[] = [];
    const p = PIECES[i.k]!;
    const cx = ((p.min[0] + p.max[0]) / 2) * i.s;
    const cz = ((p.min[2] + p.max[2]) / 2) * i.s;
    const rot = (x: number, z: number): Pt => [i.x + x * Math.cos(a) + z * Math.sin(a), i.z - x * Math.sin(a) + z * Math.cos(a)];
    ([[1, 0, w / 2], [-1, 0, w / 2], [0, 1, dep / 2], [0, -1, dep / 2]] as const).forEach(([dx, dz, half], n) => {
      const s = rot(cx + dx * half, cz + dz * half);
      const e = rot(cx + dx * (half + 1), cz + dz * (half + 1));
      const dir: Pt = [e[0] - s[0], e[1] - s[1]];
      let far = Infinity;
      room.poly.forEach((q, k) => {
        const r = room.poly[(k + 1) % room.poly.length]!;
        const ex = r[0] - q[0];
        const ez = r[1] - q[1];
        const det = dir[0] * ez - dir[1] * ex;
        if (Math.abs(det) < 1e-9) return;
        const t = ((q[0] - s[0]) * ez - (q[1] - s[1]) * ex) / det;
        const u = ((q[0] - s[0]) * dir[1] - (q[1] - s[1]) * dir[0]) / det;
        if (t > -0.01 && u >= -1e-6 && u <= 1 + 1e-6) far = Math.min(far, Math.max(0, t));
      });
      if (far < Infinity) out.push(measure(`g${n}`, s, [s[0] + dir[0] * far, s[1] + dir[1] * far], y, 'soft'));
    });
    return out;
  }
}

export function areaFinish(k: 'terrace' | 'path' | 'pool' | 'lawn' | 'bed' | 'drive'): Finish {
  const s = { terrace: 'deck', path: 'pavers', pool: 'mosaic', lawn: 'grass', bed: 'dirt', drive: 'cobble' }[k];
  return { s, c: k === 'pool' ? '#a9c0ca' : WHITE };
}
