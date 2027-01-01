import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { describe, it } from 'node:test';
import { zlibSync } from 'fflate';

import { translate } from '../../../core/i18n/translate.ts';
import { PLAIN, oppositeOf } from '../engine/colour.ts';
import { MOST_POINTS, WIDE, drop, grab, haloOf, pathOf, pull, readMarks, type Mark } from '../engine/marks.ts';
import { knownPages, pageKey } from '../engine/pages.ts';
import { readPng } from '../engine/png.ts';
import { looksBad, readBug, readInfo, readPage } from '../engine/read.ts';
import { FIRST_SPOT, SIZE, heldAt, isPlaying, placeOf, readSpot, spotAt } from '../engine/spot.ts';
import { BugService, type BugDeps, type BugReport } from '../services/bugService.ts';

const HIGH = 2000;
const draw = (tool: Mark['k'], points: [number, number][], marks: readonly Mark[] = []) => {
  const hold = grab(marks, ...points[0]!);
  let m: Mark | null = null;
  for (const [x, y] of points.slice(1)) m = pull(hold, tool, '#FF0000', x, y, HIGH, m);
  return drop(hold, tool, '#FF0000', m, HIGH);
};

describe('marks on the picture', () => {
  it('a drag makes a shape from where it began to where it ended, kept inside the picture', () => {
    assert.deepEqual(draw('rect', [[100, 100], [300, 260]])?.p, [100, 100, 300, 260]);
    assert.deepEqual(draw('oval', [[900, 1900], [1400, 2600]])?.p, [900, 1900, WIDE, HIGH]);
  });
  it('a tap puts a shape of a ready size there, never over the edge; a dot of the pen is nothing', () => {
    assert.deepEqual(draw('rect', [[500, 500]])?.p, [350, 390, 650, 610]);
    assert.deepEqual(draw('rect', [[2, 1999]])?.p, [0, 1780, 300, 2000]);
    assert.deepEqual(draw('arrow', [[500, 500]])?.p.slice(2), [500, 500]);
    assert.equal(draw('pen', [[500, 500], [502, 500]]), null);
  });
  it('a long stroke keeps its beginning and its end and stays small', () => {
    const points = Array.from({ length: 900 }, (_, i): [number, number] => [i, 2 * i]);
    const m = draw('pen', points)!;
    assert.ok(m.p.length <= MOST_POINTS * 2 + 2);
    assert.deepEqual(m.p.slice(0, 2), [0, 0]);
    assert.ok(m.p[m.p.length - 2]! > 880);
    assert.equal(readMarks([m]).length, 1);
  });
  it('the last shape is carried whole and pulled by its end; a finger beside it draws a new one', () => {
    const first: Mark = { k: 'rect', c: '#FF0000', p: [100, 100, 500, 400] };
    assert.deepEqual(draw('oval', [[300, 250], [-500, 350]], [first]), { ...first, p: [0, 200, 400, 500] });
    assert.deepEqual(draw('oval', [[500, 400], [700, 800]], [first]), { ...first, p: [100, 100, 700, 800] });
    assert.equal(draw('oval', [[800, 1000], [900, 1200]], [first])?.k, 'oval');
    assert.equal(draw('rect', [[300, 250], [400, 500]], [{ k: 'pen', c: '#FF0000', p: [100, 100, 500, 400] }])?.p[0], 300);
  });
  it('every tool has a drawing without a broken number', () => {
    for (const k of ['pen', 'rect', 'oval', 'arrow', 'line'] as const) for (const p of [[0, 0, 300, 200], [300, 200, 0, 0], [5, 5, 5, 5]]) assert.match(pathOf({ k, c: '#FF0000', p }), /^M(?!.*(NaN|undefined|Infinity))/);
  });
  it('what is no mark is left out', () => {
    const good = { k: 'line', c: '#00FF00', p: [1, 2, 3, 4] };
    assert.deepEqual(readMarks([good, null, 3, { ...good, k: 'bomb' }, { ...good, c: 'red' }, { ...good, c: 'url(#x)' }, { ...good, p: [1, 2, 3] }, { ...good, p: [1, 2, 3, '4'] }, { ...good, p: [1, 2, 3, 1e9] }]), [good]);
    assert.deepEqual(readMarks('x'), []);
  });
});

const flat = (r: number, g: number, b: number) => ({ width: 4, height: 4, data: new Uint8Array(Array.from({ length: 16 }, () => [r, g, b, 255]).flat()) });
const hue = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255] as [number, number, number];
  const top = Math.max(r, g, b);
  const gap = top - Math.min(r, g, b);
  return Math.round(60 * (top === r ? ((g - b) / gap + 6) % 6 : top === g ? (b - r) / gap + 2 : (r - g) / gap + 4));
};
describe('the automatic colour', () => {
  it('lies opposite the ruling colour', () => {
    for (const [r, g, b] of [[60, 30, 140], [220, 40, 40], [40, 200, 90], [240, 200, 30]] as const) {
      const from = hue(`#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`);
      const away = Math.abs(((hue(oppositeOf(flat(r, g, b))) - from + 540) % 360) - 180);
      assert.ok(away >= 168, `${r},${g},${b}: ${away}`);
    }
  });
  it('grey, white and nothing get the plain one', () => {
    for (const p of [flat(128, 128, 128), flat(255, 255, 255), flat(0, 0, 0), { width: 0, height: 0, data: new Uint8Array() }]) assert.equal(oppositeOf(p), PLAIN);
  });
  it('the thin edge stands out from the colour', () => {
    assert.equal(haloOf('#FFFFFF'), '#000000');
    assert.equal(haloOf('#111111'), '#FFFFFF');
  });
});

/** A PNG with one filter for each row (the checksums are not read). */
function png(width: number, rows: number[][], colour: number): Uint8Array {
  const be = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const chunk = (name: string, body: ArrayLike<number>) => [...be(body.length), ...[...name].map((c) => c.charCodeAt(0)), ...Array.from(body), 0, 0, 0, 0];
  return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunk('IHDR', [...be(width), ...be(rows.length), 8, colour, 0, 0, 0]), ...chunk('IDAT', zlibSync(new Uint8Array(rows.flat()))), ...chunk('IEND', [])]);
}
describe('reading the small picture', () => {
  it('undoes every filter', () => {
    // the same two pixels (10,20,30) (40,60,90) in every row
    const p = readPng(png(2, [[0, 10, 20, 30, 40, 60, 90], [1, 10, 20, 30, 30, 40, 60], [2, 0, 0, 0, 0, 0, 0], [3, 5, 10, 15, 15, 20, 30], [4, 0, 0, 0, 0, 0, 0]], 2))!;
    assert.equal(p.height, 5);
    for (let y = 0; y < 5; y += 1) assert.deepEqual([...p.data.slice(y * 8, y * 8 + 8)], [10, 20, 30, 255, 40, 60, 90, 255], `row ${y}`);
  });
  it('a broken file is no picture', () => {
    assert.equal(readPng(new Uint8Array([1, 2, 3])), null);
    assert.equal(readPng(png(4000, [[0]], 2)), null);
    assert.equal(readPng(png(2, [[0, 1]], 2)), null);
  });
});

describe('where the button stands', () => {
  const room = { width: 390, height: 844, top: 47, bottom: 34, left: 0, right: 0 };
  it('leans on the nearer edge, at the height where it was let go', () => {
    const right = spotAt(300, 400, room);
    assert.equal(right.side, 'right');
    assert.ok(Math.abs(placeOf(right, room).y - 400) < 1);
    assert.equal(spotAt(100, 400, room).side, 'left');
  });
  it('is inside every screen, also turned round', () => {
    for (const r of [room, { width: 844, height: 390, top: 0, bottom: 21, left: 47, right: 47 }, { width: 320, height: 568, top: 20, bottom: 0, left: 0, right: 0 }]) for (const side of ['left', 'right'] as const) for (const down of [0, 0.5, 1]) {
      const p = placeOf({ side, down }, r);
      assert.ok(p.x >= r.left && p.x + SIZE <= r.width - r.right && p.y >= r.top && p.y + SIZE <= r.height - r.bottom, JSON.stringify([r.width, side, down, p]));
    }
    assert.deepEqual(heldAt(-50, 9999, room), { x: 0, y: room.height - SIZE });
  });
  it('a strange memory is forgotten', () => {
    for (const x of [null, {}, { side: 'top', down: 0 }, { side: 'left', down: 7 }]) assert.deepEqual(readSpot(x), FIRST_SPOT);
    assert.deepEqual(readSpot({ side: 'left', down: 0.2 }), { side: 'left', down: 0.2 });
  });
  it('is see-through where somebody plays', () => {
    for (const p of ['/games/room/x', '/games/solo/racing', '/games/chat/m', '/world/room/r']) assert.ok(isPlaying(p), p);
    for (const p of ['/', '/games', '/games/ludo', '/world', '/chat/x']) assert.ok(!isPlaying(p), p);
  });
});

describe('what the staff reads', () => {
  it('survives anything a phone may have sent', () => {
    for (const raw of [null, 3, [], { page: 7, steps: 'x', battery: { level: 'full', charging: 1 }, net: { type: 'pigeon', ping: NaN } }]) {
      const i = readInfo(raw);
      assert.equal(i.page.route, '/');
      assert.equal(i.battery.level, null);
      assert.equal(i.net.type, null);
      assert.deepEqual(i.steps, []);
    }
    const b = readBug({ id: 'x', reason: 'boom', status: 'odd', reporter: {}, marks: [{}], info: {} });
    assert.deepEqual([b.reason, b.status, b.reporter, b.marks], ['other', 'new', null, []]);
    assert.deepEqual(readPage({ items: [{}, { id: 'a' }], counts: { new: 2 } }).counts, { new: 2, looking: 0, fixed: 0 });
  });
  it('says which numbers were bad', () => {
    const i = readInfo({ picture: { fps: 24, stops: 9 }, battery: { level: 0.1, charging: false }, net: { ping: 900, online: true } });
    assert.deepEqual(looksBad(i), { fps: true, battery: true, stops: true, ping: true });
    assert.deepEqual(looksBad(readInfo({ battery: { level: 0.1, charging: true }, picture: { fps: 60, stops: 0 }, net: { ping: 40, online: true } })), { fps: false, battery: false, stops: false, ping: false });
    assert.deepEqual(looksBad(readInfo({})), { fps: false, battery: false, stops: false, ping: false });
  });
  it('every page of the list has a route and a name', () => {
    const files = new Set((readdirSync('app', { recursive: true, encoding: 'utf8' })).filter((f) => f.endsWith('.tsx')).map((f) => `/${f.replace(/\.tsx$/, '').split('/').filter((s) => !/^\(.*\)$/.test(s) && s !== 'index').join('/')}`));
    for (const p of knownPages()) {
      assert.ok(files.has(p), `no page ${p}`);
      assert.notEqual(translate(pageKey(p)!), pageKey(p), p);
    }
  });
});

const report: BugReport = { id: 'r1', reason: 'button', note: ' hey ', picture: { uri: 'file:///a.jpg', mime: 'image/jpeg' }, marks: [{ k: 'line', c: '#FF0000', p: [1, 2, 3, 4] }], info: readInfo({}) };
function fake(upload: { status: number; body: string }, answer: unknown = { id: 'r1' }) {
  const calls: { name: string; args?: Record<string, unknown> }[] = [];
  const urls: string[] = [];
  const client = {
    rpc: async (name: string, args?: Record<string, unknown>) => { calls.push({ name, ...(args ? { args } : null) }); return { data: answer, error: null }; },
    auth: { getSession: async () => ({ data: { session: { access_token: 't', user: { id: 'u1' } } } }) },
  } as unknown as BugDeps['client'];
  return { calls, urls, service: new BugService({ client, supabaseUrl: 'https://x/', anonKey: 'k', transport: async (r) => { urls.push(r.url); return upload; } }) };
}
describe('sending', () => {
  it('the picture first, then the report that names it', async () => {
    const f = fake({ status: 200, body: '' });
    await f.service.send(report);
    assert.deepEqual(f.urls, ['https://x/storage/v1/object/bug-reports/u1/r1.jpg']);
    assert.equal(f.calls[0]?.args?.p_image, 'u1/r1.jpg');
    assert.equal(f.calls[0]?.args?.p_note, 'hey');
  });
  it('a second try finds its picture there already', async () => {
    const f = fake({ status: 400, body: '{"error":"Duplicate"}' });
    await f.service.send(report);
    assert.equal(f.calls.length, 1);
  });
  it('a refused picture sends no report; without a picture no marks go', async () => {
    const f = fake({ status: 403, body: '' });
    await assert.rejects(f.service.send(report), /upload_failed/);
    assert.equal(f.calls.length, 0);
    await f.service.send({ ...report, picture: null });
    assert.deepEqual([f.calls[0]?.args?.p_image, f.calls[0]?.args?.p_marks], [null, []]);
  });
  it("the database's own word comes through", async () => {
    await assert.rejects(fake({ status: 200, body: '' }, { error: 'forbidden' }).service.list(null, null, 20), /forbidden/);
  });
  it('asks the database by the names it has', () => {
    const sql = readFileSync('supabase/migrations/20270329000000_bug_reports.sql', 'utf8');
    for (const name of ['submit_bug', 'admin_bugs', 'admin_bug', 'admin_set_bug']) assert.match(sql, new RegExp(`function public\\.${name}\\(`));
    assert.ok(existsSync('supabase/rollback/20270329000000_bug_reports.down.sql'));
  });
});
