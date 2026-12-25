import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { setActiveLanguage } from '../../../../core/i18n/translate.ts';
import type { EventDraft } from '../../engine/types.ts';
import { mapEventError } from '../errors.ts';
import { SupabaseEventsService } from '../supabase/supabaseEventsService.ts';
import { unavailableEventsService } from '../unavailableEventsService.ts';

afterEach(() => setActiveLanguage('en'));

interface Call { name: string; args: Record<string, unknown> | undefined }
function fake(answer: (name: string) => { data?: unknown; error?: unknown }) {
  const calls: Call[] = [];
  const client = {
    rpc: (name: string, args?: Record<string, unknown>) => {
      calls.push({ name, args });
      return Promise.resolve({ data: null, error: null, ...answer(name) });
    },
  } as unknown as ConstructorParameters<typeof SupabaseEventsService>[0];
  return { calls, service: new SupabaseEventsService(client) };
}

const draft: EventDraft = {
  title: '  Jazz  ', description: ' hi ', category: 'dj_party', venueId: 'nightclub', startsAt: new Date('2026-09-01T18:00:00Z'), endsAt: new Date('2026-09-01T20:00:00Z'),
  timezone: 'Europe/Istanbul', maxParticipants: 30, access: 'community', joinMode: 'request', rules: 'be kind', tags: ['jazz'], coverImage: null, communityId: 'c1',
};

describe('events service calls the right functions with the right argument names', () => {
  it('create', async () => {
    const { calls, service } = fake(() => ({ data: { id: 'e1', title: 'Jazz' } }));
    const r = await service.create(draft, true);
    assert.ok(r.ok && r.value.id === 'e1');
    assert.equal(calls[0]!.name, 'create_event');
    assert.deepEqual(calls[0]!.args, {
      event_title: 'Jazz', event_description: 'hi', kind: 'party', venue: 'nightclub', start_time: '2026-09-01T18:00:00.000Z', end_time: '2026-09-01T20:00:00.000Z', max_people: 30,
      access_mode: 'community', event_category: 'dj_party', tz: 'Europe/Istanbul', rules_text: 'be kind', tag_list: ['jazz'], cover: null, community: 'c1', mode: 'request', as_draft: true,
    });
  });

  it('discover trims the search and sends nulls', async () => {
    const { calls, service } = fake(() => ({ data: [{ id: 'a' }, { id: 'b' }] }));
    const r = await service.discover('friends', { search: '  jazz ' });
    assert.ok(r.ok && r.value.items.length === 2 && r.value.next === null);
    assert.deepEqual(calls[0]!.args, { tab: 'friends', event_category: null, search: 'jazz', lim: 30, off: 0 });
    await service.discover('live', { category: 'music', search: '   ', limit: 5, offset: 10 });
    assert.deepEqual(calls[1]!.args, { tab: 'live', event_category: 'music', search: null, lim: 5, off: 10 });
  });

  it('get reads one event by id and reports a missing one', async () => {
    const found = fake(() => ({ data: [{ id: 'e9', title: 'X' }] }));
    const r = await found.service.get('e9');
    assert.ok(r.ok && r.value.id === 'e9');
    assert.deepEqual(found.calls[0]!.args, { tab: 'upcoming', event_category: null, search: null, lim: 1, event_id: 'e9' });
    const missing = await fake(() => ({ data: [] })).service.get('nope');
    assert.ok(!missing.ok && missing.error.code === 'not_found');
  });

  it('participant and lifecycle calls', async () => {
    const { calls, service } = fake((name) => ({ data: name === 'start_event' ? { room_id: 'r1' } : name === 'join_event' ? 'waitlisted' : null }));
    assert.deepEqual(await service.join('e'), { ok: true, value: 'waitlisted' });
    assert.deepEqual(await service.start('e'), { ok: true, value: 'r1' });
    await service.respondToInvitation('e', true);
    await service.respondToRequest('e', 'u', false);
    await service.invite('e', 'u');
    await service.cancelInvitation('e', 'u');
    await service.remove('e', 'u', true);
    await service.setRole('e', 'u', 'dj');
    await service.setStatus('e', 'paused');
    await service.update('e', { title: 'x' });
    await service.leave('e');
    await service.people('e', 'invited', { search: ' al ', offset: 30 });
    assert.deepEqual(calls.map((c) => c.name), ['join_event', 'start_event', 'respond_event_invitation', 'respond_event_request', 'invite_to_event', 'cancel_event_invitation',
      'remove_event_participant', 'set_event_role', 'set_event_status', 'update_event', 'leave_event', 'event_people_page']);
    assert.deepEqual(calls[11]!.args, { eid: 'e', view: 'invited', search: 'al', lim: 30, off: 30 });
    assert.deepEqual(calls[2]!.args, { eid: 'e', accept: true });
    assert.deepEqual(calls[3]!.args, { eid: 'e', target: 'u', accept: false });
    assert.deepEqual(calls[6]!.args, { eid: 'e', target: 'u', block: true });
    assert.deepEqual(calls[7]!.args, { eid: 'e', target: 'u', new_role: 'dj' });
    assert.deepEqual(calls[8]!.args, { eid: 'e', new_status: 'paused' });
    assert.deepEqual(calls[9]!.args, { eid: 'e', patch: { title: 'x' } });
  });

  it('an unexpected join answer is read as going only for the known one', async () => {
    assert.deepEqual(await fake(() => ({ data: 'going' })).service.join('e'), { ok: true, value: 'going' });
    assert.deepEqual(await fake(() => ({ data: 'requested' })).service.join('e'), { ok: true, value: 'requested' });
  });
});

describe('errors reach the user in their language, never as raw database text', () => {
  it('maps events codes and shared codes', () => {
    assert.equal(mapEventError({ message: 'event_closed' }).code, 'event_closed');
    assert.equal(mapEventError({ message: 'event_closed' }).message, 'This event is over or was cancelled.');
    setActiveLanguage('tr');
    assert.notEqual(mapEventError({ message: 'event_closed' }).message, 'This event is over or was cancelled.');
    assert.equal(mapEventError({ message: 'forbidden' }).code, 'forbidden');
    assert.equal(mapEventError({ message: 'something raw from postgres: relation x' }).code, 'unknown');
    assert.equal(mapEventError({ code: '42501' }).code, 'forbidden');
  });

  it('a failing rpc becomes a failed result, a throwing rpc too', async () => {
    const failing = await fake(() => ({ error: { message: 'event_full' } })).service.join('e');
    assert.ok(!failing.ok && failing.error.code === 'event_full');
    const throwing = new SupabaseEventsService({ rpc: () => Promise.reject(new Error('boom')) } as never);
    const r = await throwing.join('e');
    assert.ok(!r.ok && r.error.code === 'unknown');
    assert.ok(!r.ok && !r.error.message.includes('boom'));
  });
});

describe('without a backend nothing is invented', () => {
  it('every call says not_configured', async () => {
    assert.equal(unavailableEventsService.source, 'unavailable');
    for (const r of [await unavailableEventsService.discover('upcoming'), await unavailableEventsService.join('e'), await unavailableEventsService.get('e')]) {
      assert.ok(!r.ok && r.error.code === 'not_configured');
    }
  });
});
