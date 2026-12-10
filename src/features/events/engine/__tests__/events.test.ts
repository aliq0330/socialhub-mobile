import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { addDays, countsByDay, dayKey, groupByDay, monthGrid, startOfDay, weekDays } from '../calendar.ts';
import { mapEvent, mapParticipant } from '../mappers.ts';
import { HOST_ACTION_STATUS, canEdit, canTransition, displayCategory, draftPatch, hostActions, isStaff, kindForCategory, normalizeTags, primaryAction, startsIn, validateDraft } from '../rules.ts';
import { clockDiffers, clockInZone, isValidTimeZone } from '../time.ts';
import { EVENT_CATEGORIES, EVENT_STATUSES, type EventDraft, type EventItem } from '../types.ts';

const NOW = Date.parse('2026-08-10T12:00:00Z');
const iso = (offsetMin: number) => new Date(NOW + offsetMin * 60_000).toISOString();

const event = (over: Partial<EventItem> = {}): EventItem => ({
  id: 'e1', title: 'Jazz night', description: '', category: 'music', kind: 'concert', venueId: 'nightclub', startsAt: iso(120), endsAt: iso(240), timezone: 'Europe/Istanbul',
  maxParticipants: 5, access: 'public', joinMode: 'open', status: 'scheduled', roomId: null, ownerId: 'host', ownerUsername: 'h', ownerName: 'Host', coverImage: null, tags: [], rules: '',
  communityId: null, goingCount: 1, waitlistCount: 0, myStatus: null, myRole: null, updatedAt: iso(0), ...over,
});

const draft = (over: Partial<EventDraft> = {}): EventDraft => ({
  title: 'Jazz night', description: '', category: 'music', venueId: 'nightclub', startsAt: new Date(iso(60)), endsAt: new Date(iso(180)), timezone: 'Europe/Istanbul',
  maxParticipants: 20, access: 'public', joinMode: 'open', rules: '', tags: [], coverImage: null, communityId: null, ...over,
});

describe('draft validation mirrors the backend', () => {
  it('accepts a normal draft', () => assert.deepEqual(validateDraft(draft(), NOW), []));
  it('flags each bad field', () => {
    assert.deepEqual(validateDraft(draft({ title: '   ' }), NOW), ['title']);
    assert.deepEqual(validateDraft(draft({ title: 'x'.repeat(81) }), NOW), ['title']);
    assert.deepEqual(validateDraft(draft({ description: 'x'.repeat(501) }), NOW), ['description']);
    assert.deepEqual(validateDraft(draft({ rules: 'x'.repeat(1001) }), NOW), ['rules']);
    assert.deepEqual(validateDraft(draft({ maxParticipants: 1 }), NOW), ['capacity']);
    assert.deepEqual(validateDraft(draft({ maxParticipants: 201 }), NOW), ['capacity']);
    assert.deepEqual(validateDraft(draft({ maxParticipants: 2.5 }), NOW), ['capacity']);
    assert.deepEqual(validateDraft(draft({ access: 'community' }), NOW), ['community']);
    assert.deepEqual(validateDraft(draft({ coverImage: 'http://x.co/a.png' }), NOW), ['cover']);
    assert.deepEqual(validateDraft(draft({ timezone: ' ' }), NOW), ['timezone']);
    assert.deepEqual(validateDraft(draft({ tags: Array.from({ length: 9 }, (_, i) => `t${i}`) }), NOW), ['tags']);
  });
  it('checks the dates', () => {
    assert.deepEqual(validateDraft(draft({ endsAt: new Date(iso(30)) }), NOW), ['dates']);
    assert.deepEqual(validateDraft(draft({ endsAt: new Date(iso(60 + 13 * 60)) }), NOW), ['duration']);
    assert.deepEqual(validateDraft(draft({ startsAt: new Date(iso(-60)), endsAt: new Date(iso(60)) }), NOW), ['past']);
    assert.deepEqual(validateDraft(draft({ startsAt: new Date(iso(-60)), endsAt: new Date(iso(60)) }), NOW, { editing: true }), []);
    assert.deepEqual(validateDraft(draft({ startsAt: new Date(iso(60 * 24 * 400)), endsAt: new Date(iso(60 * 24 * 400 + 60)) }), NOW), ['advance']);
    assert.deepEqual(validateDraft(draft({ startsAt: new Date('nope') }), NOW), ['dates']);
  });
});

describe('tags and categories', () => {
  it('normalises tags', () => {
    assert.deepEqual(normalizeTags('Jazz, #live ,  jazz,,'), ['jazz', 'live']);
    assert.deepEqual(normalizeTags(['A', 'a', ' b ']), ['a', 'b']);
    assert.equal(normalizeTags('x'.repeat(40))[0]!.length, 24);
    assert.equal(normalizeTags('1,2,3,4,5,6,7,8,9,10').length, 8);
  });
  it('maps every category to a Phase 4 kind and old kinds back to a category', () => {
    for (const c of EVENT_CATEGORIES) assert.ok(kindForCategory(c).length > 0);
    assert.equal(displayCategory({ category: null, kind: 'movie' }), 'movie_night');
    assert.equal(displayCategory({ category: null, kind: 'something-new' }), 'special');
    assert.equal(displayCategory({ category: 'sports', kind: 'party' }), 'sports');
  });
});

describe('lifecycle', () => {
  it('mirrors the backend transition table', () => {
    assert.ok(canTransition('draft', 'scheduled'));
    assert.ok(canTransition('scheduled', 'live'));
    assert.ok(canTransition('live', 'paused') && canTransition('paused', 'live'));
    assert.ok(!canTransition('live', 'cancelled'));
    assert.ok(!canTransition('ended', 'live') && !canTransition('cancelled', 'scheduled'));
    assert.ok(!canTransition('scheduled', 'paused'));
    for (const s of EVENT_STATUSES) assert.ok(!canTransition(s, s), `${s} -> ${s}`);
  });
  it('only offers host buttons the backend would accept', () => {
    for (const status of EVENT_STATUSES) {
      for (const minutes of [-600, 0, 10, 600]) {
        const e = event({ status, startsAt: iso(minutes) });
        for (const a of hostActions(e, NOW)) {
          if (a === 'start') assert.ok(canTransition(status, 'live'), `${status} start`);
          else assert.ok(canTransition(status, HOST_ACTION_STATUS[a]), `${status} ${a}`);
        }
      }
    }
  });
  it('offers start only inside the early window', () => {
    assert.ok(!hostActions(event({ startsAt: iso(60) }), NOW).includes('start'));
    assert.ok(hostActions(event({ startsAt: iso(10) }), NOW).includes('start'));
    assert.deepEqual(hostActions(event({ status: 'ended' }), NOW), []);
  });
});

describe('who can do what, and the main button', () => {
  it('host / staff / editors', () => {
    assert.ok(isStaff(event(), 'host'));
    assert.ok(isStaff(event({ myStatus: 'going', myRole: 'moderator' }), 'u'));
    assert.ok(!isStaff(event({ myStatus: 'invited', myRole: 'moderator' }), 'u'));
    assert.ok(canEdit(event({ myStatus: 'going', myRole: 'co_host' }), 'u'));
    assert.ok(!canEdit(event({ myStatus: 'going', myRole: 'moderator' }), 'u'));
    assert.ok(!canEdit(event({ status: 'ended' }), 'host'));
  });
  it('picks the main button', () => {
    const p = (over: Partial<EventItem>, user: string | null = 'u') => primaryAction(event(over), user, NOW);
    assert.equal(p({}), 'join');
    assert.equal(p({ goingCount: 5 }), 'joinWaitlist');
    assert.equal(p({ joinMode: 'request' }), 'request');
    assert.equal(p({ access: 'invite' }), 'none');
    assert.equal(p({ access: 'invite', myStatus: 'invited' }), 'accept');
    assert.equal(p({ myStatus: 'going' }), 'leave');
    assert.equal(p({ myStatus: 'going', status: 'live', roomId: 'r' }), 'enter');
    assert.equal(p({ myStatus: 'waitlisted' }), 'leaveWaitlist');
    assert.equal(p({ myStatus: 'requested' }), 'withdraw');
    assert.equal(p({ myStatus: 'removed' }), 'none');
    assert.equal(p({ myStatus: 'blocked' }), 'none');
    assert.equal(p({ status: 'ended' }), 'none');
    assert.equal(p({ status: 'cancelled' }), 'none');
    assert.equal(p({ status: 'draft' }), 'none');
    assert.equal(p({}, null), 'none');
    assert.equal(p({ status: 'live', roomId: 'r' }), 'join');
  });
  it('the host starts inside the window and enters once live', () => {
    assert.equal(primaryAction(event({ startsAt: iso(120) }), 'host', NOW), 'none');
    assert.equal(primaryAction(event({ startsAt: iso(5) }), 'host', NOW), 'start');
    assert.equal(primaryAction(event({ status: 'live', roomId: 'r' }), 'host', NOW), 'enter');
  });
  it('words the countdown as numbers', () => {
    assert.deepEqual(startsIn(event({ startsAt: iso(30) }), NOW), { unit: 'minutes', value: 30 });
    assert.deepEqual(startsIn(event({ startsAt: iso(180) }), NOW), { unit: 'hours', value: 3 });
    assert.deepEqual(startsIn(event({ startsAt: iso(60 * 24 * 5) }), NOW), { unit: 'days', value: 5 });
    assert.equal(startsIn(event({ startsAt: iso(-1) }), NOW), null);
  });
});

describe('edit patch', () => {
  it('is empty when nothing changed', () => {
    const e = event({ category: 'music' });
    const d = draft({ startsAt: new Date(e.startsAt), endsAt: new Date(e.endsAt), maxParticipants: e.maxParticipants });
    assert.deepEqual(draftPatch(e, d), {});
  });
  it('contains only what changed', () => {
    const e = event();
    const d = draft({ startsAt: new Date(e.startsAt), endsAt: new Date(e.endsAt), maxParticipants: 9, tags: ['a'], title: ' New ' });
    assert.deepEqual(draftPatch(e, d), { tags: ['a'], title: 'New', max_participants: 9 });
  });
  it('leaves locked fields out once the event started', () => {
    const e = event({ status: 'live' });
    const d = draft({ startsAt: new Date(e.startsAt), endsAt: new Date(e.endsAt), maxParticipants: 9, description: 'new text', title: 'Other' });
    assert.deepEqual(draftPatch(e, d), { description: 'new text' });
  });
  it('sends both times when either moved', () => {
    const e = event();
    const d = draft({ startsAt: new Date(e.startsAt), endsAt: new Date(Date.parse(e.endsAt) + 60_000), maxParticipants: e.maxParticipants });
    const patch = draftPatch(e, d);
    assert.ok('starts_at' in patch && 'ends_at' in patch);
  });
  it('stores a category for an event that had none', () => {
    const e = event({ category: null, kind: 'party' });
    const d = draft({ category: 'social', startsAt: new Date(e.startsAt), endsAt: new Date(e.endsAt), maxParticipants: e.maxParticipants });
    assert.equal(draftPatch(e, d).category, 'social');
  });
});

describe('mapping backend rows', () => {
  it('maps a full row', () => {
    const e = mapEvent({ id: 'a', title: 'T', category: 'gaming', event_type: 'tournament', venue_id: 'arena', starts_at: iso(1), ends_at: iso(2), timezone: 'UTC', max_participants: '12', access: 'community', join_mode: 'request',
      status: 'live', room_id: 'r', owner_id: 'o', owner_username: 'ann', owner_display_name: 'Ann', tags: ['x', 3], going_count: 4, my_status: 'going', my_role: 'speaker' });
    assert.equal(e.category, 'gaming');
    assert.equal(e.maxParticipants, 12);
    assert.deepEqual(e.tags, ['x']);
    assert.equal(e.ownerName, 'Ann');
    assert.equal(e.myRole, 'speaker');
    assert.equal(e.waitlistCount, 0);
  });
  it('falls back safely for unknown or missing values', () => {
    const e = mapEvent({ id: 'a', category: 'bogus', access: 'bogus', status: 'bogus', join_mode: 'bogus', my_status: 'bogus' });
    assert.equal(e.category, null);
    assert.equal(e.access, 'invite');
    assert.equal(e.joinMode, 'request');
    assert.equal(e.status, 'scheduled');
    assert.equal(e.myStatus, null);
    assert.equal(mapEvent(null).id, '');
  });
  it('maps participants', () => {
    const p = mapParticipant({ user_id: 'u', username: 'bob', display_name: null, role: 'dj', status: 'going' });
    assert.deepEqual([p.displayName, p.role, p.status, p.avatarUrl], ['bob', 'dj', 'going', null]);
    assert.equal(mapParticipant({ role: 'x', status: 'y' }).role, 'audience');
  });
});

describe('calendar', () => {
  const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).getTime();
  it('groups by local day, sorted', () => {
    const a = event({ id: 'a', startsAt: new Date(at(2026, 7, 11, 20)).toISOString() });
    const b = event({ id: 'b', startsAt: new Date(at(2026, 7, 11, 9)).toISOString() });
    const c = event({ id: 'c', startsAt: new Date(at(2026, 7, 10, 22)).toISOString() });
    const groups = groupByDay([a, b, c]);
    assert.deepEqual(groups.map((g) => g.key), ['2026-08-10', '2026-08-11']);
    assert.deepEqual(groups[1]!.events.map((e) => e.id), ['b', 'a']);
    assert.equal(countsByDay([a, b, c]).get('2026-08-11'), 2);
  });
  it('builds month grids for both week starts', () => {
    const aug = monthGrid(2026, 7, 1); // 1 Aug 2026 is a Saturday
    assert.equal(aug[0]![0]!.key, '2026-07-27');
    assert.equal(aug[0]![5]!.key, '2026-08-01');
    assert.ok(aug.every((w) => w.length === 7));
    assert.equal(aug.length, 6);
    assert.equal(monthGrid(2026, 1, 1).length, 5); // February 2026 starts on a Sunday: with Monday first, 6 leading blanks + 28 days = 5 weeks
    assert.equal(monthGrid(2026, 1, 0).length, 4); // Sunday first: exactly 4 weeks
  });
  it('week starts on the requested day', () => {
    const days = weekDays(at(2026, 7, 12), 1);
    assert.equal(days[0]!.key, '2026-08-10');
    assert.equal(days[6]!.key, '2026-08-16');
    assert.equal(weekDays(at(2026, 7, 12), 0)[0]!.key, '2026-08-09');
  });
  it('handles month and year boundaries and day keys', () => {
    assert.equal(dayKey(addDays(at(2026, 11, 31), 1)), '2027-01-01');
    assert.equal(dayKey(startOfDay(at(2026, 0, 5, 23))), '2026-01-05');
    for (const [y, m] of [[2026, 11], [2027, 0], [2028, 1]] as const) {
      const grid = monthGrid(y, m, 1);
      const inMonth = grid.flat().filter((c) => c.inMonth).length;
      assert.equal(inMonth, new Date(y, m + 1, 0).getDate());
    }
  });
});

describe('time zones', () => {
  it('validates zones', () => {
    assert.ok(isValidTimeZone('Europe/Istanbul'));
    assert.ok(!isValidTimeZone('Mars/Base'));
  });
  it('shows the clock in a zone', () => {
    assert.equal(clockInZone('2026-08-10T17:30:00Z', 'Europe/Istanbul', 'en-GB'), '20:30');
    assert.equal(clockInZone('2026-08-10T17:30:00Z', 'UTC', 'tr-TR'), '17:30');
    assert.equal(clockInZone('2026-08-10T17:30:00Z', 'Mars/Base', 'en-GB'), '17:30');
    assert.equal(clockInZone('garbage', 'UTC', 'en-GB'), '');
    assert.ok(clockDiffers('2026-08-10T17:30:00Z', 'Europe/Istanbul', 'UTC', 'en-GB'));
    assert.ok(!clockDiffers('2026-08-10T17:30:00Z', 'UTC', 'UTC', 'en-GB'));
  });
});
