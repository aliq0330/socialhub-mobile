import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import en from '../../i18n/locales/en/moderation.ts';
import tr from '../../i18n/locales/tr/moderation.ts';
import { DEMO_ID_PREFIX, demoNumber, isDemoId } from '../ids.ts';

const at = (p: string) => new URL(`../../../../${p}`, import.meta.url);
const SQL = readFileSync(at('supabase/migrations/20261226000000_demo_content.sql'), 'utf8');
const PEOPLE = [...SQL.matchAll(/\(\s*(\d+), '([a-z0-9_]+)',[^\n]*\n\s*'\{"schemaVersion"/g)].map((m) => ({ n: Number(m[1]), username: m[2]! }));

describe('demo accounts', () => {
  it('the app and the database agree on which ids are demo ids', () => {
    assert.ok(SQL.includes(`'${DEMO_ID_PREFIX}' || lpad(n::text, 12, '0')`));
    assert.equal(demoNumber(`${DEMO_ID_PREFIX}000000000016`), 16);
    assert.equal(isDemoId(`${DEMO_ID_PREFIX}000000000101`), true);
    for (const id of [null, undefined, '', '3f2b8c1e-1111-4222-8333-444455556666']) {
      assert.equal(isDemoId(id), false);
      assert.equal(demoNumber(id), null);
    }
  });
  it('16 people, each with a valid username and a picture', () => {
    assert.equal(PEOPLE.length, 16);
    assert.equal(new Set(PEOPLE.map((p) => p.username)).size, 16);
    const pictures = readFileSync(at('src/core/demo/index.ts'), 'utf8');
    for (const p of PEOPLE) {
      assert.match(p.username, /^[a-z0-9_]{3,20}$/);
      const file = `assets/demo/${String(p.n).padStart(2, '0')}.webp`;
      assert.ok(existsSync(at(file)), file);
      assert.ok(pictures.includes(file), `${file} is not listed`);
    }
  });
  it('every audit action the migration records has a text in both languages', () => {
    const actions = [...SQL.matchAll(/_audit\((?:me|null), '([a-z_]+)'/g)].map((m) => m[1]!);
    assert.ok(actions.length >= 3);
    for (const a of actions) for (const l of [en, tr]) assert.equal(typeof (l.action as Record<string, string>)[a], 'string', a);
  });
});
