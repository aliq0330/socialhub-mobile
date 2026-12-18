import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import en from '../../../core/i18n/locales/en/moderation.ts';
import tr from '../../../core/i18n/locales/tr/moderation.ts';
import { REPORT_REASON_IDS, REPORT_STATUSES, REPORT_TARGET_KINDS, RESTRICTION_KINDS, SECURITY_KINDS } from '../domain/policy.ts';
import { MODERATION_CODE_KEYS, mapModerationError } from '../errors.ts';

const SQL = readFileSync(new URL('../../../../supabase/migrations/20261219000000_trust_safety_phase9.sql', import.meta.url), 'utf8');

describe('moderation errors', () => {
  it('every code the Phase 9 functions raise has its own text', () => {
    const raised = new Set([...SQL.matchAll(/raise exception '([a-z_]+)'/g)].map((m) => m[1] as string));
    raised.add('forbidden'); // returned as {"error":"forbidden"} by _deny
    raised.delete('immutable'); // only a direct write to an audit table raises it, and clients have no table privileges
    for (const code of raised) assert.ok(MODERATION_CODE_KEYS[code], `no text for ${code}`);
  });
  it('maps raised codes, returned refusals and network failures', () => {
    assert.equal(mapModerationError({ message: 'account_suspended', code: 'P0001' }).code, 'account_suspended');
    assert.equal(mapModerationError({ message: 'appeal_pending' }).code, 'appeal_pending');
    assert.equal(mapModerationError(new TypeError('Network request failed')).code, 'network');
    assert.equal(mapModerationError({ message: 'something new' }).code, 'unknown');
    assert.notEqual(mapModerationError({ message: 'forbidden' }).message, 'forbidden');
  });
});

describe('moderation texts cover every server value in both languages', () => {
  const both = (pick: (l: typeof en) => Record<string, unknown>, ids: readonly string[], what: string) => {
    for (const id of ids) {
      assert.equal(typeof pick(en)[id], 'string', `en ${what}.${id}`);
      assert.equal(typeof pick(tr as typeof en)[id], 'string', `tr ${what}.${id}`);
    }
  };
  it('reasons, kinds, statuses, restrictions, security kinds', () => {
    both((l) => l.reason, REPORT_REASON_IDS, 'reason');
    both((l) => l.kind, REPORT_TARGET_KINDS, 'kind');
    both((l) => l.status, REPORT_STATUSES, 'status');
    both((l) => l.restriction, RESTRICTION_KINDS, 'restriction');
    both((l) => l.restrictionHint, RESTRICTION_KINDS, 'restrictionHint');
    both((l) => l.securityKind, SECURITY_KINDS, 'securityKind');
  });
  it('every action name the migration records', () => {
    const actions = new Set<string>();
    for (const m of SQL.matchAll(/_audit\(me, '([a-z_]+)'/g)) actions.add(m[1] as string);
    // every quoted room_/community_/message_ action in a _mod_action(...) call (up to its semicolon)
    for (const call of SQL.matchAll(/_mod_action\(([^;]*);/g)) {
      for (const m of (call[1] ?? '').matchAll(/'((?:room|community)_[a-z_]+|message_delete)'/g)) actions.add(m[1] as string);
    }
    for (const k of RESTRICTION_KINDS) { actions.add(`restrict_${k}`); actions.add(`lift_${k}`); }
    assert.ok(actions.size > 30);
    both((l) => l.action, [...actions], 'action');
  });
});
