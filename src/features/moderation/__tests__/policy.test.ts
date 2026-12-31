import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  MODERATOR_MAX_MINUTES, OPEN_REPORT_STATUSES, REPORT_REASON_IDS, REPORT_STATUSES, REPORT_TARGET_KINDS, RESTRICTION_KINDS, SECURITY_KINDS,
  SECURITY_SEVERITIES, SECURITY_STATUSES, blocks, canAppeal, canRestrict, canTransition, durationsFor, isActiveNow, needsResolution, nextStatuses,
  restrictableKinds,
} from '../domain/policy.ts';
import type { ReportStatus, StaffRole } from '../types/index.ts';

const SQL = readFileSync(new URL('../../../../supabase/migrations/20261219000000_trust_safety_phase9.sql', import.meta.url), 'utf8');
const POSTS_SQL = readFileSync(new URL('../../../../supabase/migrations/20261223000000_social_posts.sql', import.meta.url), 'utf8');
const CHEATS = readFileSync(new URL('../../../../supabase/migrations/20270315000000_anti_cheat.sql', import.meta.url), 'utf8');

/** The quoted values of the first `check (<col> in (...))` after `anchor`. */
function checkList(anchor: string, sql = SQL): string[] {
  const at = sql.indexOf(anchor);
  assert.ok(at >= 0, `anchor not found: ${anchor}`);
  const m = /in \(([^)]*)\)/.exec(sql.slice(at));
  assert.ok(m, `no list after ${anchor}`);
  return [...(m[1] ?? '').matchAll(/'([a-z_]+)'/g)].map((x) => x[1] as string);
}

describe('the client mirror matches the Phase 9 migration', () => {
  it('report target kinds: Phase 9 plus the post kinds of the posts migration', () => {
    const phase9 = checkList('target_kind    text not null check');
    const widened = [...(/check \(target_kind in \(([^)]*)\)/.exec(POSTS_SQL.replace(/\s+/g, ' '))?.[1] ?? '').matchAll(/'([a-z_]+)'/g)].map((x) => x[1] as string);
    assert.deepEqual(widened, [...phase9, 'post', 'comment']);
    assert.deepEqual([...REPORT_TARGET_KINDS], widened);
  });
  it('report statuses', () => assert.deepEqual([...REPORT_STATUSES], checkList("check (status in ('pending', 'under_review'")));
  it('restriction kinds', () => assert.deepEqual([...RESTRICTION_KINDS], checkList("kind          text not null check (kind in ('suspended'")));
  it('security event kinds, severities and statuses', () => {
    assert.deepEqual([...SECURITY_KINDS], checkList("security_events_kind_check check (kind in ('unauthorized_access'", CHEATS));
    assert.deepEqual([...SECURITY_SEVERITIES], checkList("severity      text not null check (severity in"));
    assert.deepEqual([...SECURITY_STATUSES], checkList("status        text not null default 'open' check (status in ('open'"));
  });
  it('the seeded reason taxonomy', () => {
    const seed = SQL.slice(SQL.indexOf('insert into public.report_reasons'), SQL.indexOf('on conflict (id) do nothing;'));
    const ids = [...seed.matchAll(/^\s+\('([a-z_]+)',/gm)].map((m) => m[1]);
    assert.deepEqual(ids, [...REPORT_REASON_IDS]);
  });
  it('the moderator time limit', () => {
    assert.match(SQL, new RegExp(`\\('mod_max_minutes',\\s*${MODERATOR_MAX_MINUTES},`));
  });
  it('the transition rules are the ones in _report_transition_ok', () => {
    for (const line of [
      "when old_status in ('pending', 'under_review') then new_status in ('under_review', 'escalated', 'action_taken', 'dismissed')",
      "when old_status = 'escalated' then role = 'admin' and new_status in ('under_review', 'action_taken', 'dismissed')",
      "when old_status in ('action_taken', 'dismissed') then new_status = 'closed' or (role = 'admin' and new_status = 'under_review')",
      "when old_status = 'closed' then role = 'admin' and new_status = 'under_review'",
    ]) assert.ok(SQL.includes(line), line);
  });
});

describe('report workflow', () => {
  const roles: StaffRole[] = ['moderator', 'admin'];
  it('never moves to the same status or back to pending', () => {
    for (const role of roles) for (const s of REPORT_STATUSES) {
      assert.equal(canTransition(s, s, role), false);
      assert.equal(nextStatuses(s, role).includes('pending'), false);
    }
  });
  it('moderators work open reports but cannot settle escalated ones or reopen', () => {
    assert.deepEqual(nextStatuses('pending', 'moderator'), ['under_review', 'escalated', 'action_taken', 'dismissed']);
    assert.deepEqual(nextStatuses('under_review', 'moderator'), ['escalated', 'action_taken', 'dismissed']);
    assert.deepEqual(nextStatuses('escalated', 'moderator'), []);
    assert.deepEqual(nextStatuses('action_taken', 'moderator'), ['closed']);
    assert.deepEqual(nextStatuses('closed', 'moderator'), []);
  });
  it('admins settle escalated reports and reopen finished ones', () => {
    assert.deepEqual(nextStatuses('escalated', 'admin'), ['under_review', 'action_taken', 'dismissed']);
    assert.deepEqual(nextStatuses('dismissed', 'admin'), ['under_review', 'closed']);
    assert.deepEqual(nextStatuses('closed', 'admin'), ['under_review']);
  });
  it('a decision needs a written resolution', () => {
    const need = REPORT_STATUSES.filter(needsResolution);
    assert.deepEqual(need, ['action_taken', 'dismissed'] as ReportStatus[]);
    assert.deepEqual([...OPEN_REPORT_STATUSES], ['pending', 'under_review', 'escalated']);
  });
});

describe('restriction rules', () => {
  it('staff act only on lower ranks', () => {
    assert.equal(canRestrict('moderator', 'moderator', 'chat', 60), false);
    assert.equal(canRestrict('moderator', 'admin', 'chat', 60), false);
    assert.equal(canRestrict('admin', 'admin', 'chat', 60), false);
    assert.equal(canRestrict('admin', 'moderator', 'suspended', null), true);
    assert.equal(canRestrict('moderator', null, 'chat', 60), true);
  });
  it('moderators: time-limited, at most the limit, never the economy', () => {
    assert.equal(canRestrict('moderator', null, 'suspended', null), false);
    assert.equal(canRestrict('moderator', null, 'suspended', MODERATOR_MAX_MINUTES), true);
    assert.equal(canRestrict('moderator', null, 'suspended', MODERATOR_MAX_MINUTES + 1), false);
    assert.equal(canRestrict('moderator', null, 'economy', 60), false);
    assert.equal(canRestrict('admin', null, 'economy', null), true);
    assert.equal(restrictableKinds('moderator').includes('economy'), false);
    assert.equal(restrictableKinds('admin').length, RESTRICTION_KINDS.length);
    assert.ok(durationsFor('moderator').every((m) => m !== null && m <= MODERATOR_MAX_MINUTES));
    assert.ok(durationsFor('admin').includes(null));
  });
  it('the server minimum and maximum duration', () => {
    assert.equal(canRestrict('admin', null, 'chat', 4), false);
    assert.equal(canRestrict('admin', null, 'chat', 5), true);
    assert.equal(canRestrict('admin', null, 'chat', 5256001), false);
  });
  it('a suspension blocks every action, a restriction only its own', () => {
    assert.equal(blocks(['suspended'], 'chat'), true);
    assert.equal(blocks(['chat'], 'chat'), true);
    assert.equal(blocks(['chat'], 'room'), false);
    assert.equal(blocks([], 'chat'), false);
  });
  it('in force now, and when an appeal may be filed', () => {
    const now = Date.parse('2026-12-19T12:00:00Z');
    assert.equal(isActiveNow({ revokedAt: null, startsAt: '2026-12-19T00:00:00Z', endsAt: null }, now), true);
    assert.equal(isActiveNow({ revokedAt: null, startsAt: '2026-12-19T00:00:00Z', endsAt: '2026-12-19T11:00:00Z' }, now), false);
    assert.equal(isActiveNow({ revokedAt: '2026-12-19T10:00:00Z', startsAt: '2026-12-19T00:00:00Z', endsAt: null }, now), false);
    assert.equal(isActiveNow({ revokedAt: null, startsAt: '2026-12-20T00:00:00Z', endsAt: null }, now), false);
    assert.equal(canAppeal({ active: true, appeal: null }), true);
    assert.equal(canAppeal({ active: true, appeal: { status: 'pending' } }), false);
    assert.equal(canAppeal({ active: true, appeal: { status: 'rejected' } }), true);
    assert.equal(canAppeal({ active: false, appeal: null }), false);
  });
});
