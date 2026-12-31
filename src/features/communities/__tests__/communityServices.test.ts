import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { RpcClient } from '../../../shared/utils/rpc.ts';
import { MockCommunityService } from '../services/mock/mockCommunityService.ts';
import { SupabaseCommunityService } from '../services/supabase/supabaseCommunityService.ts';

type Handler = (args: Record<string, unknown> | undefined) => { data?: unknown; error?: { message: string; code?: string } | null };

function fakeRpc(handlers: Record<string, Handler>) {
  const calls: Array<{ name: string; args: Record<string, unknown> | undefined }> = [];
  const client = {
    rpc: (name: string, args?: Record<string, unknown>) => {
      calls.push({ name, args });
      const h = handlers[name];
      if (!h) return Promise.resolve({ data: null, error: { message: 'missing' } });
      const r = h(args);
      return Promise.resolve({ data: r.data ?? null, error: r.error ?? null });
    },
  } as unknown as RpcClient;
  return { client, calls };
}

const CID = '11111111-1111-4111-8111-111111111111';

describe('SupabaseCommunityService', () => {
  it('sends discover filters with the exact argument names and maps the cards', async () => {
    const { client, calls } = fakeRpc({ discover_communities: () => ({ data: [{ id: CID, name: 'Pixel', category: 'gaming', visibility: 'public', member_count: 3 }] }) });
    const r = await new SupabaseCommunityService(client).discover({ search: ' pix ', category: 'gaming', sort: 'new' });
    assert.ok(r.ok);
    if (r.ok) assert.equal(r.value.items[0]?.name, 'Pixel');
    assert.deepEqual(calls[0]?.args, { search: 'pix', cat: 'gaming', sort: 'new', lim: 30, off: 0 });
  });

  it('asks for members, requests, invites and reports in pages, and for the numbers alone', async () => {
    const { client, calls } = fakeRpc({
      community_members_page: () => ({ data: [] }), join_requests_page: () => ({ data: [] }), community_invites_page: () => ({ data: [] }), community_reports_page: () => ({ data: [] }),
      community_waiting: () => ({ data: { requests: 4, reports: null } }),
    });
    const s = new SupabaseCommunityService(client);
    await s.listMembers(CID, 50, ' ada ');
    await s.listRequests(CID, 30);
    await s.listInvites(CID, null);
    await s.listReports(CID, null);
    assert.deepEqual(await s.waiting(CID), { ok: true, value: { requests: 4, reports: null } });
    assert.deepEqual(calls.map((c) => c.args), [
      { cid: CID, search: 'ada', lim: 50, off: 50 }, { cid: CID, lim: 30, off: 30 }, { cid: CID, lim: 30, off: 0 }, { cid: CID, lim: 30, off: 0 }, { cid: CID },
    ]);
  });

  it('creates a community with a trimmed name and defaults', async () => {
    const { client, calls } = fakeRpc({
      create_community: () => ({ data: { id: CID, slug: 'pixel' } }),
      get_community: (a) => ({ data: { id: a?.ref, name: 'Pixel', category: 'gaming', visibility: 'private', my_role: 'owner', my_status: 'active', full: true } }),
    });
    const r = await new SupabaseCommunityService(client).create({ name: '  Pixel ', category: 'gaming', visibility: 'private' });
    assert.ok(r.ok);
    if (r.ok) assert.equal(r.value.myRole, 'owner');
    assert.equal(calls[0]?.args?.com_name, 'Pixel');
    assert.equal(calls[0]?.args?.com_discoverable, true);
    assert.equal(calls[1]?.name, 'get_community');
    if (r.ok) assert.equal(r.value.name, 'Pixel');
  });

  it('sends who may write in a channel only when it was chosen', async () => {
    const { client, calls } = fakeRpc({ update_channel: () => ({ data: null }) });
    const service = new SupabaseCommunityService(client);
    await service.updateChannel(CID, { whoCanPost: 'moderators' });
    await service.updateChannel(CID, { description: 'x' });
    assert.equal(calls[0]?.args?.poster, 'moderators');
    assert.equal(calls[1]?.args?.poster, null);
  });

  it('turns database error codes into stable, translated failures and never leaks raw text', async () => {
    const { client } = fakeRpc({ join_community: () => ({ error: { message: 'P0001: banned', code: 'P0001' } }), kick_community_member: () => ({ error: { message: 'insufficient_rank', code: 'P0001' } }) });
    const service = new SupabaseCommunityService(client);
    const joined = await service.join(CID);
    assert.equal(joined.ok, false);
    const kicked = await service.kick(CID, CID);
    assert.equal(kicked.ok, false);
    if (!kicked.ok) assert.ok(!kicked.error.message.includes('insufficient_rank'));
  });

  it('returns the one-time invite token and passes the ttl and use limit', async () => {
    const { client, calls } = fakeRpc({ create_community_invite: () => ({ data: 'tok-123' }) });
    const r = await new SupabaseCommunityService(client).createInvite(CID, 24, 5);
    assert.deepEqual(r.ok && r.value, 'tok-123');
    assert.deepEqual(calls[0]?.args, { cid: CID, ttl_hours: 24, uses: 5 });
  });

  it('survives a thrown transport error', async () => {
    const client = { rpc: () => { throw new Error('socket closed'); } } as unknown as RpcClient;
    const r = await new SupabaseCommunityService(client).mine();
    assert.equal(r.ok, false);
  });
});

describe('MockCommunityService', () => {
  it('lists demo communities and refuses everything that needs a server', async () => {
    const service = new MockCommunityService();
    const list = await service.discover({});
    assert.ok(list.ok && list.value.items.length > 0);
    const filtered = await service.discover({ search: 'zzzz-no-match' });
    assert.ok(filtered.ok && filtered.value.items.length === 0);
    for (const result of [await service.join(CID), await service.createInvite(CID), await service.kick(CID, CID)]) {
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.error.code, 'not_configured');
    }
  });
});
