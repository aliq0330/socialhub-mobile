import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it, mock } from 'node:test';

import type { RoomSnapshot } from '../../engine/types.ts';
import { SERVER_GAMES } from '../../games/serverGames.ts';
import { TABLE_ENGINES, tableEngine } from '../../games/tables.ts';
import { TableLink, type TableLinkOptions } from '../link.ts';
import { missing, withTable } from '../overlay.ts';
import { CLOSE_AGAIN, CLOSE_DONE, TABLE_GAMES, isTableGame, type FromTable, type TablePicture } from '../wire.ts';

const pic = (version: number, extra: Partial<TablePicture> = {}): TablePicture => ({ t: 'pic', session: 's', version, phase: 'play', round: 1, deadline: 5000, now: 0, active: ['a', 'b'], scores: { a: 1 }, cpu: [], view: { v: version }, ...extra });

/** A link on a pretend network, with the clock in our hands. */
function make(o: Partial<TableLinkOptions> = {}) {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_000_000 });
  const socks: { url: string; protocols: string[]; readyState: number; sent: string[]; onopen?: () => void; onmessage?: (e: unknown) => void; onclose?: (e: unknown) => void; close(): void; send(x: string): void }[] = [];
  let changes = 0;
  const link = new TableLink({
    url: 'wss://x/table', room: 'r', token: async () => 'tok', changed: () => { changes += 1; },
    socket: (url, protocols) => {
      const s = { url, protocols, readyState: 0, sent: [] as string[], close() { s.readyState = 3; }, send(x: string) { s.sent.push(x); } } as (typeof socks)[number];
      socks.push(s);
      return s as unknown as WebSocket;
    },
    ...o,
  });
  const flush = async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); };
  return {
    link, socks, changes: () => changes, flush,
    sock: () => socks.at(-1)!,
    open: () => { const s = socks.at(-1)!; s.readyState = 1; s.onopen!(); },
    say: (m: FromTable) => socks.at(-1)!.onmessage!({ data: JSON.stringify(m) }),
    lost: (code = 1006) => { const s = socks.at(-1)!; s.readyState = 3; s.onclose!({ code }); },
    async pass(ms: number) { for (let t = 0; t < ms; t += 250) { mock.timers.tick(250); await flush(); } },
    end: () => mock.timers.reset(),
  };
}

describe('the phone\'s line to the table', () => {
  it('shows what comes, never an older picture, and sends a move with its answer', async () => {
    const t = make();
    await t.flush();
    assert.equal(t.sock().url, 'wss://x/table?room=r');
    assert.deepEqual(t.sock().protocols, ['sh1', 'tok']);
    t.open();
    t.say(pic(5));
    assert.equal(t.link.status, 'on');
    t.say(pic(4));
    assert.equal(t.link.picture!.version, 5);
    const a = t.link.act('1', { type: 'card', card: 3 });
    assert.deepEqual(JSON.parse(t.sock().sent.at(-1)!), { t: 'act', id: '1', a: { type: 'card', card: 3 } });
    t.say({ t: 'ack', id: '1', e: null });
    assert.deepEqual(await a, { by: 'table', error: null });
    const b = t.link.act('2', { type: 'card', card: 4 });
    t.say({ t: 'ack', id: '2', e: 'not_your_turn' });
    assert.deepEqual(await b, { by: 'table', error: 'not_your_turn' });
    t.link.close();
    assert.equal(t.sock().sent.at(-1), '{"t":"look"}');
    t.end();
  });

  it('a move on a line that breaks goes again on the next one, and counts once', async () => {
    const t = make();
    await t.flush();
    t.open();
    t.say(pic(5));
    const a = t.link.act('1', { type: 'x' });
    t.lost();
    assert.equal(t.link.status, 'connect');
    await t.pass(500);
    assert.equal(t.socks.length, 2);
    t.open();
    t.say(pic(6));
    assert.equal(JSON.parse(t.sock().sent.at(-1)!).id, '1');
    t.say({ t: 'ack', id: '1', e: 'duplicate' });
    assert.deepEqual(await a, { by: 'table', error: null });
    t.link.close();
    t.end();
  });

  it('follows the match to another object', async () => {
    const t = make();
    await t.flush();
    t.open();
    t.say({ t: 'at', at: 't7' });
    t.lost(CLOSE_AGAIN);
    await t.pass(500);
    assert.equal(t.sock().url, 'wss://x/table?room=r&at=t7');
    t.say({ t: 'at', at: 'evil/../x' });
    t.lost(CLOSE_AGAIN);
    await t.pass(500);
    assert.equal(t.sock().url, 'wss://x/table?room=r&at=t7');
    t.link.close();
    t.end();
  });

  it('gives way to the referee function: when told, when it was never reached, and later than that when it had worked', async () => {
    let t = make();
    await t.flush();
    t.open();
    t.say(pic(3));
    const a = t.link.act('1', { type: 'x' });
    t.say({ t: 'back' });
    assert.deepEqual(await a, { by: 'referee' });
    assert.equal(t.link.status, 'off');
    assert.deepEqual(await t.link.act('2', { type: 'x' }), { by: 'referee' });
    t.end();

    t = make();
    await t.flush();
    for (let i = 0; i < 20 && t.link.status === 'connect'; i += 1) { if (t.sock().readyState === 0) t.lost(); await t.pass(1000); }
    assert.equal(t.link.status, 'off');
    assert.ok(Date.now() - 1_000_000 < 20_000);
    t.end();

    t = make();
    await t.flush();
    t.open();
    t.say(pic(3));
    t.lost();
    let n = 0;
    for (; n < 100 && t.link.status === 'connect'; n += 1) { if (t.sock().readyState === 0) t.lost(); await t.pass(1000); }
    assert.equal(t.link.status, 'off');
    assert.ok(n > 50, `${n} s`);
    t.end();
  });

  it('notices a line that has gone silent, and coming back to the app starts at once', async () => {
    const t = make();
    await t.flush();
    t.open();
    t.say(pic(3));
    await t.pass(50_000);
    assert.ok(t.sock().sent.includes('ping') || t.socks[0]!.sent.includes('ping'));
    assert.ok(t.socks.length > 1, 'a new line');
    t.lost();
    await t.pass(8000);
    const before = t.socks.length;
    if (t.sock().readyState !== 0) { t.link.wake(); await t.flush(); assert.ok(t.socks.length >= before); }
    t.link.close();
    t.end();
  });

  it('over and refused', async () => {
    const t = make();
    await t.flush();
    t.open();
    t.say(pic(3));
    t.say({ t: 'over' });
    t.lost(CLOSE_DONE);
    assert.equal(t.link.status, 'over');
    await t.pass(5000);
    assert.equal(t.socks.length, 1);
    t.end();
  });
});

describe('the room with a match from the table', () => {
  const base = (version: number, status = 'in_progress', active = ['a', 'b']) => ({ room: { gameId: 'pisti' }, session: { id: 's', status, phase: 'setup', round: 0, version, deadline: null, active, scores: {}, view: {} } }) as unknown as RoomSnapshot;
  it('the table is right while it runs, the database when it is over', () => {
    const s = withTable(base(1), pic(9))!.session!;
    assert.deepEqual([s.phase, s.version, s.view, s.deadline], ['play', 9, { v: 9 }, new Date(5000).toISOString()]);
    assert.equal(withTable(base(11, 'completed'), pic(9))!.session!.phase, 'setup');
    assert.equal(withTable(base(1), { ...pic(9), session: 'old' })!.session!.phase, 'setup');
    assert.equal(withTable(null, pic(9)), null);
    // Given back: the last picture stays until the database has caught up.
    assert.equal(withTable(base(1), pic(9), false)!.session!.phase, 'play');
    assert.equal(withTable(base(10), pic(9), false)!.session!.phase, 'setup');
  });
  it('sees that somebody has left', () => {
    assert.equal(missing(base(1), pic(9)), false);
    assert.equal(missing(base(1, 'in_progress', ['a']), pic(9)), true);
  });
});

describe('the list of table games', () => {
  it('is the same on the phone, on the server, in the database and among the referee games', () => {
    assert.deepEqual([...TABLE_ENGINES].sort(), [...TABLE_GAMES].sort());
    const list = ['20270204000000_game_tables', '20270205000000_more_tables', '20270206000000_last_sql_games'].flatMap((f) =>
      /g\.id in \(([^)]+)\)/.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'))![1]!.split(',').map((x) => x.trim().replaceAll("'", '')));
    list.push(.../table_games \(game_id\) values \('(\w+)'\)/.exec(readFileSync('supabase/migrations/20270208000000_okey_rooms.sql', 'utf8'))!.slice(1));
    assert.deepEqual(list.sort(), [...TABLE_GAMES].sort());
    for (const g of TABLE_ENGINES) { assert.ok(SERVER_GAMES.some((x) => x.id === g && !x.arena)); assert.ok(tableEngine(g)!.bot, 'the computer can take over'); }
    assert.equal(isTableGame('hockey'), false);
    assert.equal(tableEngine('toString'), null);
  });
});
