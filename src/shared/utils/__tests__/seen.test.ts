import assert from 'node:assert/strict';
import { it } from 'node:test';

import { SeenAnswers } from '../seen.ts';

it('gives the answer it has when the server says that it is the same', async () => {
  const calls: unknown[] = [];
  const client = { rpc: async (name: string, args?: Record<string, unknown>) => { calls.push([name, args]); return { data: args?.seen === 'h1' ? { same: true } : { hash: 'h1', value: [1, 2] }, error: null }; } };
  const seen = new SeenAnswers();
  const ask = () => seen.ask(client, 'x_seen', { a: 1 }, { name: 'x' });
  assert.deepEqual((await ask()).data, [1, 2]);
  assert.deepEqual((await ask()).data, [1, 2]);
  assert.deepEqual(calls, [['x_seen', { a: 1, seen: null }], ['x_seen', { a: 1, seen: 'h1' }]]);
  await seen.ask(client, 'x_seen', { a: 2 }, { name: 'x' });
  assert.deepEqual(calls[2], ['x_seen', { a: 2, seen: null }]);
});

it('uses the old function on an older database, and asks for the new one only once', async () => {
  const calls: string[] = [];
  const client = { rpc: async (name: string) => { calls.push(name); return name === 'x' ? { data: 'old', error: null } : { data: null, error: { code: 'PGRST202' } }; } };
  const seen = new SeenAnswers();
  assert.equal((await seen.ask(client, 'x_seen', {}, { name: 'x' })).data, 'old');
  assert.equal((await seen.ask(client, 'x_seen', {}, { name: 'x' })).data, 'old');
  assert.deepEqual(calls, ['x_seen', 'x', 'x']);
});

it('does not hide a refusal', async () => {
  const seen = new SeenAnswers();
  const refused = await seen.ask({ rpc: async () => ({ data: null, error: { message: 'not_signed_in' } }) }, 'x_seen', {}, { name: 'x' });
  assert.deepEqual(refused.error, { message: 'not_signed_in' });
});
