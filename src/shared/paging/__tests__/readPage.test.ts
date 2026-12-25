import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { nameMatches, readPage } from '../readPage.ts';

type Row = { id: number; username: string };
const mapError = (e: unknown) => ({ code: String((e as { message?: string }).message), message: 'text' });
const ask = (client: Parameters<typeof readPage>[0], offset: number | null, search?: string) =>
  readPage<Row, number>(client, { name: 'things_page', args: { search: search ?? null }, offset, size: 2, old: { name: 'list_things', keep: (r) => nameMatches(r, search) }, map: (r) => r.id, mapError });

describe('one page of a list', () => {
  it('asks for a part, and a full one says there may be more', async () => {
    const calls: unknown[] = [];
    const all = [1, 2, 3].map((id) => ({ id, username: `u${id}` }));
    const client = { rpc: async (name: string, args?: Record<string, unknown>) => (calls.push([name, args]), { data: all.slice(args!.off as number, (args!.off as number) + (args!.lim as number)), error: null }) };
    assert.deepEqual(await ask(client, null), { ok: true, value: { items: [1, 2], next: 2 } });
    assert.deepEqual(await ask(client, 2), { ok: true, value: { items: [3], next: null } });
    assert.deepEqual(calls[1], ['things_page', { search: null, lim: 2, off: 2 }]);
  });

  it('uses the whole list of an older database, searched here, and remembers that', async () => {
    const calls: string[] = [];
    const client = {
      rpc: async (name: string) => {
        calls.push(name);
        return name === 'things_page' ? { data: null, error: { code: 'PGRST202', message: 'no function' } } : { data: [{ id: 1, username: 'ada' }, { id: 2, username: 'bob' }, { id: 3, username: 'adam' }], error: null };
      },
    };
    assert.deepEqual(await ask(client, null, 'AD'), { ok: true, value: { items: [1, 3], next: null } });
    await ask(client, null);
    assert.deepEqual(calls, ['things_page', 'list_things', 'list_things']);
  });

  it('gives refusals and lost connections as results', async () => {
    const refused = await ask({ rpc: async () => ({ data: null, error: { message: 'forbidden' } }) }, null);
    const lost = await ask({ rpc: async () => { throw new Error('lost'); } }, null);
    assert.deepEqual([refused, lost].map((r) => !r.ok && r.error.code), ['forbidden', 'lost']);
  });
});
