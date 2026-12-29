import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { handle, MAX_BODY } from '../../../../../../../supabase/functions/okey-bank/handler.ts';

const SECRET = 'a'.repeat(64);
const ENV = { url: 'https://db', serviceKey: 'service', secret: SECRET };
const post = (body: unknown, secret: string | null = SECRET) => new Request('https://x', { method: 'POST', headers: secret === null ? {} : { 'x-okey-secret': secret }, body: typeof body === 'string' ? body : JSON.stringify(body) });

function database(answer: () => Response = () => new Response('null')) {
  const asked: { url: string; body: unknown; key: string | null }[] = [];
  const http = (async (u: string, init: RequestInit) => {
    asked.push({ url: u, body: JSON.parse(String(init.body)), key: new Headers(init.headers).get('apikey') });
    return answer();
  }) as unknown as typeof fetch;
  return { asked, http };
}

describe('okey-bank', () => {
  it('stays shut without the secret, with a wrong one, and when none is set', async () => {
    const db = database();
    const ask = { fn: 'okey_chips_refund', args: { match: 'm' } };
    assert.equal((await handle(post(ask, null), ENV, db.http)).status, 401);
    assert.equal((await handle(post(ask, 'b'.repeat(64)), ENV, db.http)).status, 401);
    assert.equal((await handle(post(ask, ''), { ...ENV, secret: '' }, db.http)).status, 503);
    assert.equal((await handle(post(ask, 'short'), { ...ENV, secret: 'short' }, db.http)).status, 503);
    assert.equal((await handle(new Request('https://x'), ENV, db.http)).status, 405);
    assert.equal(db.asked.length, 0);
  });

  it('passes on the functions of the tables, and no other', async () => {
    const db = database(() => new Response('{"ok":true}'));
    for (const fn of ['okey_chips_refusal', 'okey_chips_hold', 'okey_chips_refund', 'okey_record_game', 'table_open', 'table_who', 'table_put', 'racing_submit_record', 'subway_submit_record']) {
      const r = await handle(post({ fn, args: { a: 1 } }), ENV, db.http);
      assert.equal(r.status, 200);
      assert.deepEqual(await r.json(), { ok: true });
      assert.deepEqual(db.asked.at(-1), { url: `https://db/rest/v1/rpc/${fn}`, body: { a: 1 }, key: 'service' });
    }
    const before = db.asked.length;
    for (const bad of [{ fn: 'delete_account', args: {} }, { fn: '../profiles', args: {} }, { fn: 'okey_chips_hold', args: [] }, { fn: 'okey_chips_hold' }, null, 'no json', { fn: 'events', args: {} }]) assert.equal((await handle(post(bad), ENV, db.http)).status, 400, JSON.stringify(bad));
    assert.equal((await handle(post('x'.repeat(MAX_BODY + 1)), ENV, db.http)).status, 413);
    assert.equal(db.asked.length, before);
  });

  it('writes the move log with known columns only, and says when the database refuses', async () => {
    const db = database(() => new Response(null, { status: 201 }));
    const row = { game_id: 'g', seq: 0, hand_no: 1, seat: 2, actor: 'human', action: { t: 'draw' }, at: 'now' };
    assert.equal((await handle(post({ fn: 'events', args: [{ ...row, extra: 1 }] }), ENV, db.http)).status, 200);
    assert.deepEqual(db.asked[0]!.body, [row]);
    const broken = database(() => new Response('{"message":"secret detail"}', { status: 500 }));
    const r = await handle(post({ fn: 'okey_record_game', args: { p: {} } }), ENV, broken.http);
    assert.equal(r.status, 502);
    assert.equal((await r.text()).includes('secret detail'), false);
    const refused = database(() => new Response('{"message":"too_fast"}', { status: 400 }));
    assert.deepEqual(await (await handle(post({ fn: 'racing_submit_record', args: {} }), ENV, refused.http)).json(), { error: 'database', status: 400, code: 'too_fast' }, 'our own codes are for the player');
  });
});
