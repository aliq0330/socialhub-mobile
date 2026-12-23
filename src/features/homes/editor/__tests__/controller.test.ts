import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { commit, historyOf, undo } from '../../engine/history.ts';
import { PIECES } from '../../engine/catalog.ts';
import { TEMPLATES } from '../../engine/templates/index.ts';
import { elevation, type HomeDoc } from '../../engine/types.ts';
import { EditorController } from '../controller.ts';

function open(id: string) {
  let h = historyOf<HomeDoc>(TEMPLATES.find((t) => t.id === id)!.make());
  const port = {
    get doc() {
      return h.now;
    },
    change: (d: HomeDoc, tag: string | null = null) => void (h = commit(h, d, tag)),
    settle: () => void (h = { ...h, tag: null }),
  };
  const c = new EditorController(port);
  c.rig.size(390, 844);
  c.goLevel(0);
  c.setCamera('top');
  c.frame();
  c.rig.now = { ...c.rig.goal };
  const px = (x: number, z: number, y = elevation(h.now, c.state.level)): [number, number] => {
    const s = c.rig.spot(x, y, z)!;
    return [s.x, s.y];
  };
  const drag = (a: [number, number], b: [number, number]) => {
    c.begin(...a);
    for (let i = 1; i <= 8; i++) c.move(a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8, (b[0] - a[0]) / 8, (b[1] - a[1]) / 8);
    c.end();
  };
  return { c, px, drag, now: () => h.now, back: () => void (h = undo(h)), steps: () => h.past.length };
}

describe('the camera', () => {
  it('a point on the screen and its ray belong together, from any side', () => {
    const { c } = open('villa');
    c.setCamera('orbit');
    for (const [yaw, tilt] of [[0, 0.5], [2, 1.2], [-1.3, 0.1]] as const) {
      c.rig.now = { ...c.rig.now, yaw, tilt, fov: 42, far: 20 };
      const s = c.rig.spot(3, 0, -2)!;
      const { o, d } = c.rig.ray(s.x, s.y);
      const t = -o[1] / d[1];
      assert.ok(Math.hypot(o[0] + d[0] * t - 3, o[2] + d[2] * t + 2) < 1e-6);
    }
  });
  it('sliding keeps the ground under the fingers', () => {
    const { c } = open('villa');
    const before = c.ground(200, 400)!;
    c.rig.slide(30, -20);
    const after = c.ground(230, 380)!;
    assert.ok(Math.hypot(before[0] - after[0], before[1] - after[1]) < 0.02, `${before} ${after}`);
  });
  it('glides and comes to rest', () => {
    const { c } = open('villa');
    c.setCamera('orbit');
    let n = 0;
    while (c.rig.step(1 / 30) && n < 400) n++;
    assert.ok(n > 3 && n < 120, String(n));
  });
});

describe('hands of the editor', () => {
  it('draws a room with a drag, names it, and one undo takes it back', () => {
    const e = open('empty');
    e.c.setTool({ t: 'room', use: 'living' });
    e.drag(e.px(-3, -2), e.px(3, 2));
    assert.equal(e.now().walls.length, 4);
    const r = e.c.plans[0]!.rooms;
    assert.equal(r.length, 1);
    assert.equal(r[0]!.info?.use, 'living');
    assert.equal(e.c.chosenRoom, r[0]);
    assert.ok(e.c.marks.labels.some((l) => l.unit === 'm2'));
    e.back();
    assert.equal(e.now().walls.length, 0);
  });

  it('puts a door into a wall, slides it along, and refuses where there is none', () => {
    const e = open('empty');
    let told = '';
    e.c.onNotice = (w) => (told = w);
    e.c.setTool({ t: 'room', use: 'living' });
    e.drag(e.px(-3, -2), e.px(3, 2));
    e.c.setTool({ t: 'opening', k: 'door' });
    e.c.tap(...e.px(-6, 6));
    assert.equal(told, 'needs_wall');
    e.c.tap(...e.px(-1, 2));
    assert.equal(e.now().openings.length, 1);
    const at = e.now().openings[0]!.at;
    e.drag(e.px(-1, 2), e.px(1.5, 2));
    assert.ok(Math.abs(Math.abs(e.now().openings[0]!.at - at) - 2.5) < 0.15, `${at} ${e.now().openings[0]!.at}`);
  });

  it('moves a sofa as one step, together with what stands on a table', () => {
    const e = open('minimal');
    const table = e.now().items.find((i) => PIECES[i.k]!.cat === 'living' && e.now().items.some((o) => o.l === i.l && o.y > 0.2 && Math.hypot(o.x - i.x, o.z - i.z) < 0.4 && PIECES[o.k]!.place !== 'ceiling' && PIECES[o.k]!.place !== 'wall'))!;
    const on = e.now().items.find((o) => o.y > 0.2 && Math.hypot(o.x - table.x, o.z - table.z) < 0.4 && PIECES[o.k]!.place !== 'ceiling' && PIECES[o.k]!.place !== 'wall')!;
    e.c.choose(table.id);
    const steps = e.steps();
    e.drag(e.px(table.x, table.z), e.px(table.x + 0.5, table.z + 0.3));
    const t2 = e.now().items.find((i) => i.id === table.id)!;
    const o2 = e.now().items.find((i) => i.id === on.id)!;
    assert.ok(Math.hypot(t2.x - table.x, t2.z - table.z) > 0.2);
    assert.ok(Math.abs(o2.x - on.x - (t2.x - table.x)) < 0.01 && Math.abs(o2.z - on.z - (t2.z - table.z)) < 0.01, 'what stands on it goes along');
    assert.equal(e.steps(), steps + 1);
  });

  it('turns with the ring and catches quarter turns', () => {
    const e = open('empty');
    const id = e.c.place('armchair-tub', 0, 0)!;
    const ring = e.c.marks.ring!;
    e.drag(e.px(ring.x + ring.r, ring.z), e.px(ring.x, ring.z - ring.r));
    const r = e.now().items.find((i) => i.id === id)!.r;
    assert.equal(Math.abs(r), 90);
  });

  it('new pieces look for a free place; several can be chosen, copied and removed', () => {
    const e = open('empty');
    const ids = [1, 2, 3].map(() => e.c.place('armchair-tub', 0, 0)!);
    const [a, b] = ids.map((id) => e.now().items.find((i) => i.id === id)!);
    assert.ok(Math.hypot(a!.x - b!.x, a!.z - b!.z) > 0.5);
    e.c.set({ many: true, choice: { ids: [], room: null } });
    ids.forEach((id) => e.c.choose(id));
    assert.equal(e.c.chosenItems.length, 3);
    e.c.copy();
    assert.equal(e.now().items.length, 6);
    assert.equal(e.c.chosenItems.length, 3);
    e.c.remove();
    assert.equal(e.now().items.length, 3);
  });

  it('paints a wall, a whole room and the outside', () => {
    const e = open('empty');
    e.c.setTool({ t: 'room', use: 'living' });
    e.drag(e.px(-3, -2), e.px(3, 2));
    e.c.setCamera('orbit');
    e.c.rig.goal = e.c.rig.now = { x: 0, y: 1, z: 0, yaw: 0, tilt: 0.45, far: 10, fov: 42 };
    const back = e.c.rig.spot(0.5, elevation(e.now(), 0) + 1.6, -1.9)!;
    e.c.wallTop = (id, full) => (e.now().walls.find((w) => w.id === id)!.az > 0 && e.now().walls.find((w) => w.id === id)!.bz > 0 ? 0.28 : full);
    const f = { s: 'velvet', c: '#33473a' };
    e.c.setTool({ t: 'paint', f, wide: false });
    e.c.tap(back.x, back.y);
    const painted = () => e.now().walls.reduce((n, w) => n + Number(w.fa.s === 'velvet') + Number(w.fb.s === 'velvet'), 0);
    assert.equal(painted(), 1);
    e.c.setTool({ t: 'paint', f, wide: true });
    e.c.tap(back.x, back.y);
    assert.equal(painted(), 4);
  });

  it('needs a level above for stairs', () => {
    const e = open('empty');
    let told = '';
    e.c.onNotice = (w) => (told = w);
    e.c.setTool({ t: 'stair' });
    e.c.tap(...e.px(0, 0));
    assert.equal(told, 'needs_level');
  });

  it('a pool is drawn, chosen, and its corner pulls the rectangle', () => {
    const e = open('empty');
    e.c.setTool({ t: 'area', k: 'pool' });
    e.drag(e.px(-3, 2), e.px(1, 5));
    const a = e.now().areas[0]!;
    assert.equal(e.c.state.choice.ids[0], a.id);
    e.drag(e.px(1, 5), e.px(3, 6));
    const xs = e.now().areas[0]!.pts.map((p) => p[0]);
    const zs = e.now().areas[0]!.pts.map((p) => p[1]);
    assert.deepEqual([Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)].map((v) => Math.round(v)), [-3, 3, 2, 6]);
  });
});

describe('while a finger holds something', () => {
  it('the picture sees every step, the document changes once, when it is let go', () => {
    const { c, now, steps, px } = open('villa');
    const item = now().items.find((i) => i.l === 0 && PIECES[i.k]!.place === 'floor')!;
    c.choose(item.id);
    const before = now();
    const past = steps();
    const [x, y] = px(item.x, item.z);
    c.begin(x, y);
    for (let i = 1; i <= 6; i++) c.move(x + i * 6, y, 6, 0);
    assert.equal(now(), before);
    assert.ok(c.isLive(0));
    assert.notEqual(c.doc.items.find((i) => i.id === item.id)!.x, item.x);
    const held = c.doc;
    c.end();
    assert.equal(now(), held);
    assert.equal(c.isLive(0), false);
    assert.equal(steps(), past + 1);
  });
  it('a second finger keeps what was moved so far; undo in the middle lets go of it', () => {
    const { c, now, px } = open('villa');
    const item = now().items.find((i) => i.l === 0 && PIECES[i.k]!.place === 'floor')!;
    c.choose(item.id);
    const [x, y] = px(item.x, item.z);
    c.begin(x, y);
    c.move(x + 40, y, 40, 0);
    const held = c.doc;
    c.cancel();
    assert.equal(now(), held);
    c.begin(...px(c.doc.items.find((i) => i.id === item.id)!.x, item.z));
    c.move(x + 90, y, 50, 0);
    c.refresh();
    assert.equal(c.doc, now());
  });
});
