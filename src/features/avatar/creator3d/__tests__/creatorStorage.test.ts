import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createDefaultCreatorConfig } from '../engine/config.ts';
import { MockCreatorConfigService, SupabaseCreatorConfigService, fromStoredDocument, isMissingColumn, toStoredDocument, type CreatorDbClient } from '../services/creatorService.ts';
import { EMPTY_CREATOR_LOCAL, MAX_NAME_LENGTH, GUEST, cleanName, lookFor, parseCreatorLocal } from '../store/creatorLocal.ts';

describe('creator local store (device draft)', () => {
  it('turns damaged stored data into a valid state; a look of the old creators comes back as its sex', () => {
    assert.deepEqual(parseCreatorLocal(null), EMPTY_CREATOR_LOCAL);
    const s = parseCreatorLocal({ draft: { sex: 'female', heightCm: 999, morphs: { nose: 'x' } }, saved: { sex: 'male', animation: 'Yawn' }, name: 42, favourites: [{ id: 1 }], savedView: { yaw: 1 } });
    assert.equal(s.draft?.sex, 'female');
    assert.equal(s.draft?.schemaVersion, 7);
    assert.equal(s.saved?.animation, 'Yawn');
    assert.equal(s.name, '');
    assert.deepEqual(Object.keys(s).sort(), ['draft', 'name', 'owner', 'saved', 'savedAt']);
    assert.equal(cleanName('x'.repeat(80)).length, MAX_NAME_LENGTH);
    assert.equal(cleanName('  Ayşe   Yılmaz '), 'Ayşe Yılmaz');
  });
});

describe('whose look the creator opens with', () => {
  const draft = createDefaultCreatorConfig('female');
  const saved = createDefaultCreatorConfig('male');
  const local = (owner: string | null) => ({ draft, saved, savedAt: 'x', name: 'Ayşe', owner });
  it('a second account on the same phone never starts with the first one\'s avatar or name', () => {
    assert.equal(lookFor(local('a'), 'a', true)?.config, draft);
    assert.equal(lookFor(local('a'), 'b', true), null);
    assert.equal(lookFor(local('a'), 'b', false), null);
    assert.equal(lookFor(local('a'), GUEST, false), null);
  });
  it('an avatar saved without an account comes along, a mere draft does not', () => {
    assert.equal(lookFor(local(GUEST), 'b', true)?.config, saved);
    assert.equal(lookFor({ ...local(GUEST), saved: null }, 'b', true), null);
  });
  it('what an older app stored counts, but not for an account without an avatar', () => {
    assert.equal(lookFor(local(null), 'b', false)?.config, draft);
    assert.equal(lookFor(local(null), 'b', true), null);
  });
});

/** A tiny stand-in for the Supabase query builder: records calls and answers from a script. */
function fakeClient(script: { select?: { data: unknown; error: unknown }; update?: { error: unknown }; insert?: { error: unknown } }) {
  const calls: Array<{ op: string; payload?: unknown }> = [];
  const client = {
    from(table: string) {
      assert.equal(table, 'avatars');
      const builder = {
        select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(script.select ?? { data: null, error: null }) }) }),
        update: (payload: unknown) => {
          calls.push({ op: 'update', payload });
          return { eq: () => Promise.resolve(script.update ?? { error: null }) };
        },
        insert: (payload: unknown) => {
          calls.push({ op: 'insert', payload });
          return Promise.resolve(script.insert ?? { error: null });
        },
      };
      return builder;
    },
  } as unknown as CreatorDbClient;
  return { client, calls };
}

describe('creator account storage (avatars.creator_config)', () => {
  const cfg = { ...createDefaultCreatorConfig('female'), animation: 'Celebrate' as const };
  it('stores settings JSON with the name, never geometry, and reads it back', () => {
    const doc = toStoredDocument(cfg, 'Ayşe');
    assert.equal(doc.name, 'Ayşe');
    assert.ok(JSON.stringify(doc).length < 300);
    const back = fromStoredDocument(JSON.parse(JSON.stringify(doc)));
    assert.equal(back?.config.sex, 'female');
    assert.equal(back?.config.animation, 'Celebrate');
    assert.equal(back?.name, 'Ayşe');
    assert.equal(fromStoredDocument(null), null);
  });
  it('a document written by the old creator reads as its sex (no migration of stored rows is needed)', () => {
    const back = fromStoredDocument({ schemaVersion: 1, sex: 'male', morphs: { faceRealistic: 1 }, heightCm: 180, name: 'Old' });
    assert.equal(back?.config.sex, 'male');
    assert.equal(back?.config.schemaVersion, 7);
    assert.equal(back?.name, 'Old');
  });
  it('updates the existing avatar row', async () => {
    const { client, calls } = fakeClient({ select: { data: { id: 'a1' }, error: null } });
    const r = await new SupabaseCreatorConfigService(client).save({ userId: 'u1', config: cfg, name: 'A' });
    assert.ok(r.ok);
    assert.equal(calls[0]!.op, 'update');
    assert.ok((calls[0]!.payload as { creator_config: object }).creator_config);
  });
  it('creates the avatar row (3D only, legacy required columns filled) when there is none', async () => {
    const { client, calls } = fakeClient({ select: { data: null, error: null } });
    const r = await new SupabaseCreatorConfigService(client).save({ userId: 'u1', config: cfg, name: 'A' });
    assert.ok(r.ok);
    const row = calls[0]!.payload as Record<string, unknown>;
    assert.equal(calls[0]!.op, 'insert');
    assert.equal(row.user_id, 'u1');
    assert.equal(row.character_type, 'creator3d');
    assert.match(String(row.body_model_id), /^creator3d\.(male|female)$/);
    assert.match(String(row.character_type), /^[a-z][a-z0-9_]{1,31}$/); // the table's check
    assert.match(String(row.body_model_id), /^[a-z][a-z0-9_.-]{1,63}$/);
    assert.ok(row.creator_config);
  });
  it('says not_available (instead of failing silently) while the column is not deployed', async () => {
    const missing = { code: 'PGRST204', message: "Could not find the 'creator_config' column of 'avatars' in the schema cache" };
    assert.ok(isMissingColumn(missing));
    assert.ok(!isMissingColumn({ code: '42501', message: 'permission denied' }));
    const { client } = fakeClient({ select: { data: { id: 'a1' }, error: null }, update: { error: missing } });
    const r = await new SupabaseCreatorConfigService(client).save({ userId: 'u1', config: cfg, name: '' });
    assert.ok(!r.ok && r.error.code === 'not_available');
    const load = await new SupabaseCreatorConfigService(fakeClient({ select: { data: null, error: { code: '42703', message: 'column avatars.creator_config does not exist' } } }).client).load('u1');
    assert.ok(!load.ok && load.error.code === 'not_available');
  });
  it('demo mode keeps the avatar in memory', async () => {
    const svc = new MockCreatorConfigService();
    assert.ok((await svc.save({ userId: 'u', config: cfg, name: 'N' })).ok);
    const r = await svc.load('u');
    assert.ok(r.ok && r.value?.name === 'N' && r.value.config.animation === 'Celebrate');
  });
});
