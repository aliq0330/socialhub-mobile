import assert from 'node:assert/strict';
import { it } from 'node:test';

// @ts-expect-error a plain script without types
import { linkSfu } from '../../../../../tools/workers/link-sfu.mjs';

const reply = (status: number, v: unknown) => new Response(JSON.stringify(v), { status });

it('the SFU app and the TURN key are made once, and the secrets go to the Worker only', async () => {
  const asked: string[] = [];
  const said: string[] = [];
  const put: Record<string, string>[] = [];
  const http = async (url: string) => {
    asked.push(url.replace(/^https:\/\/[^/]+/, ''));
    if (url.includes('/realtime/')) return reply(404, { errors: [{ code: 7003, message: 'no route' }] });
    if (url.includes('/calls/apps')) return reply(200, { result: { uid: 'app1', secret: 'geheim1' } });
    if (url.includes('/turn_keys')) return reply(200, { result: { uid: 'turn1', key: 'geheim2' } });
    return reply(201, { sessionId: 's' });
  };
  const o = { account: 'acc', token: 't', http, put: async (s: Record<string, string>) => { put.push(s); }, log: (x: string) => said.push(x) };
  await linkSfu({ ...o, have: [] });
  assert.deepEqual(put, [{ SFU_APP: 'app1', SFU_SECRET: 'geheim1', TURN_KEY: 'turn1', TURN_SECRET: 'geheim2' }]);
  assert.ok(!said.join().includes('geheim'));
  const n = asked.length;
  assert.equal(await linkSfu({ ...o, have: ['SFU_APP', 'SFU_SECRET', 'TURN_KEY', 'TURN_SECRET'] }), 'there');
  assert.equal(asked.length, n);
});

it('without the permission nothing is changed and the reason is told', async () => {
  const http = async () => reply(403, { errors: [{ code: 10000, message: 'Authentication error' }] });
  await assert.rejects(linkSfu({ have: [], account: 'a', token: 't', http, put: async () => assert.fail('nothing to set') }), /403 10000/);
});
