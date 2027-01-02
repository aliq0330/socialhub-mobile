import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  deniedCode, mapAccountStatus, mapAdminUsers, mapDashboard, mapEconomyOverview, mapMuted, mapMyReports, mapPerf, mapReasons, mapReportDetail, mapRestriction,
  mapSecurityEvents, mapStaff, mapStaffRole, mapSubmit, mapUserDetail, nextCursor, personLabel,
} from '../services/mappers.ts';

const P = { id: 'u1', username: 'ayse', display_name: 'Ayşe', avatar_url: null };

describe('moderation mappers', () => {
  it('a staff refusal is a value, not data', () => {
    assert.equal(deniedCode({ error: 'forbidden' }), 'forbidden');
    assert.equal(deniedCode({ ok: true }), null);
    assert.equal(deniedCode([]), null);
    assert.equal(deniedCode(null), null);
  });

  it('reasons, submit results and my reports', () => {
    assert.deepEqual(mapReasons([{ id: 'spam', severity: 1 }, { severity: 3 }, 'x']), [{ id: 'spam', severity: 1 }]);
    assert.deepEqual(mapSubmit({ id: 'r1', duplicate: true }), { id: 'r1', duplicate: true });
    assert.deepEqual(mapSubmit(null), { id: '', duplicate: false });
    const mine = mapMyReports([{ id: 'r1', target_kind: 'message', reason_id: 'hate', status: 'under_review', created_at: 'c', updated_at: 'u', target: P },
      { id: 'r2', target_kind: 'from_the_future', status: 'weird' }]);
    assert.equal(mine.length, 2);
    assert.deepEqual(mine[0]?.target, { id: 'u1', username: 'ayse', displayName: 'Ayşe', avatarUrl: null });
    // unknown values from a newer server fall back to safe ones
    assert.equal(mine[1]?.targetKind, 'user');
    assert.equal(mine[1]?.status, 'pending');
    assert.equal(mine[1]?.reasonId, 'other');
  });

  it('account status with an active restriction and its latest appeal', () => {
    const s = mapAccountStatus({
      staff_role: 'superuser', suspended: true,
      restrictions: [{ id: 'x', kind: 'suspended', starts_at: 's', ends_at: null, reason: 'spam', created_at: 'c', revoked_at: null, revoke_reason: null, active: true,
        appeal: { id: 'a', status: 'pending', created_at: 'c', decision: null, reviewed_at: null } }],
    });
    assert.equal(s.staffRole, null, 'an unknown role is no role');
    assert.equal(s.suspended, true);
    assert.equal(s.restrictions[0]?.appeal?.status, 'pending');
    assert.equal('createdBy' in (s.restrictions[0] ?? {}), false, 'the user view never carries staff fields');
    const staffView = mapRestriction({ id: 'y', kind: 'chat', created_by: P, report_id: 'r' });
    assert.equal(staffView.createdBy?.username, 'ayse');
    assert.equal(staffView.reportId, 'r');
    assert.equal(staffView.active, false);
  });

  it('muted people, staff role and staff list', () => {
    assert.deepEqual(mapMuted([{ ...P, muted_at: 't' }, { nope: 1 }]), [{ id: 'u1', username: 'ayse', displayName: 'Ayşe', avatarUrl: null, mutedAt: 't' }]);
    assert.equal(mapStaffRole('admin'), 'admin');
    assert.equal(mapStaffRole('owner'), null);
    assert.equal(mapStaff([{ ...P, role: 'moderator', since: 's' }, { ...P, id: 'u2', role: 'root' }]).length, 1);
  });

  it('dashboard numbers default to zero', () => {
    const d = mapDashboard({ role: 'moderator', users_total: 12, reports_pending: '3' });
    assert.equal(d.usersTotal, 12);
    assert.equal(d.reportsPending, 3);
    assert.equal(d.securityHigh, 0);
  });

  it('users, user detail and report detail', () => {
    const users = mapAdminUsers([{ ...P, created_at: 'c', status: 'suspended', staff_role: null, open_reports: 2 }]);
    assert.equal(users[0]?.status, 'suspended');
    assert.equal(users[0]?.openReports, 2);
    const u = mapUserDetail({ person: P, status: 'restricted', restrictions: [], reports_against: [{ id: 'r', target_kind: 'user', reason_id: 'spam', status: 'pending', priority: 3, created_at: 'c' }],
      reports_by: 4, actions: [{ id: 7, scope: 'room', action: 'room_ban', actor: P, created_at: 'c' }], security_events: 1, wallet: { balance: 10, total_earned: 30, total_spent: 20 } });
    assert.equal(u.reportsAgainst[0]?.priority, 3);
    assert.equal(u.actions[0]?.scope, 'room');
    assert.deepEqual(u.wallet, { balance: 10, totalEarned: 30, totalSpent: 20 });
    assert.equal(mapUserDetail({ person: P, wallet: null }).wallet, null);
    const r = mapReportDetail({ id: 'r', target_kind: 'message', target_id: 't', reason_id: 'hate', status: 'escalated', priority: 4, source: 'chat_report',
      evidence: [{ id: 'e', kind: 'message', snapshot: { content: 'hi' }, created_at: 'c' }], notes: [{ id: 'n', author: P, body: 'x', created_at: 'c' }],
      history: [{ action: 'report_status', actor: P, detail: { to: 'escalated' }, created_at: 'c' }], target_status: null });
    assert.equal(r.source, 'chat_report');
    assert.equal(r.evidence[0]?.snapshot.content, 'hi');
    assert.equal(r.notes[0]?.author?.id, 'u1');
    assert.equal(r.targetStatus, null);
  });

  it('security events and economy overview', () => {
    const e = mapSecurityEvents([{ id: '5', kind: 'mass_reporting', severity: 'extreme', status: 'open', detail: { n: 5 }, created_at: 'c' }]);
    assert.equal(e[0]?.id, 5);
    assert.equal(e[0]?.severity, 'low', 'unknown severity is the lowest, never escalated by the client');
    assert.equal(mapEconomyOverview({ available: false }).available, false);
    const eco = mapEconomyOverview({ available: true, coins_in_circulation: 100, top_earners_24h: [{ ...P, earned: 9 }], recent_flags: [{ id: 1, kind: 'cap', user: P, day: 'd' }] });
    assert.equal(eco.topEarners24h[0]?.earned, 9);
    assert.equal(eco.recentFlags[0]?.kind, 'cap');
  });

  it('names and cursors', () => {
    assert.equal(personLabel({ id: 'abcdefgh-1234', username: null, displayName: null, avatarUrl: null }), 'abcdefgh');
    assert.equal(personLabel({ id: 'x', username: 'ali', displayName: null, avatarUrl: null }), '@ali');
    assert.equal(personLabel(null), '—');
    assert.equal(nextCursor([{ c: 'a' }, { c: 'b' }], 2, (r) => r.c), 'b');
    assert.equal(nextCursor([{ c: 'a' }], 2, (r) => r.c), undefined);
  });

  it('how smoothly the games run: numbers of any form, nothing invented', () => {
    const p = mapPerf({ hours: 336, samples: 9, installs: 3, areas: [{ area: 'copsrobbers', installs: 2, samples: 9, fps: 41.5, slow: 4, stops: 2.3, ms: 380, load: 5200, last: '2027-01-02T15:00:00Z', chips: [{ chip: 'mali-g78', samples: 4, fps: 24, slow: 4, stops: 3, level: 'low' }, {}] }, { samples: 3 }] });
    assert.deepEqual([p.samples, p.areas.length, p.areas[0]!.lastAt], [9, 1, '2027-01-02T15:00:00Z']);
    assert.deepEqual([p.areas[0]!.fps, p.areas[0]!.longestMs, p.areas[0]!.loadMs], [41.5, 380, 5200]);
    assert.deepEqual(p.areas[0]!.chips.map((c) => [c.chip, c.level]), [['mali-g78', 'low'], ['unknown', null]]);
    assert.deepEqual(mapPerf(null).areas, []);
  });
});
