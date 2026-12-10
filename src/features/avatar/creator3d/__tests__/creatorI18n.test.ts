import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { rawMessage } from '../../../../core/i18n/translate.ts';
import { BROW_STYLES, createDefaultCreatorConfig, skinTexturesFor } from '../engine/config.ts';
import { CLIP_KEY, CREATOR_CLIPS, EXPRESSION_IDS } from '../engine/expressions.ts';
import { CLOTHING_COLORS, EYE_COLORS, HAIR_COLORS, SKIN_TINTS } from '../engine/palettes.ts';
import { BODY_PRESETS, CREATOR_CATEGORIES, FACE_PRESETS, SLIDERS } from '../engine/sliders.ts';
import { SEXES, type CreatorManifest } from '../engine/types.ts';
import { addFavourite, cleanName, EMPTY_CREATOR_LOCAL, MAX_FAVOURITES, parseCreatorLocal, removeFavourite } from '../store/creatorLocal.ts';
import { MockCreatorConfigService, SupabaseCreatorConfigService, fromStoredDocument, isMissingColumn, toStoredDocument, type CreatorDbClient } from '../services/creatorService.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..', '..', '..');
const manifest = (sex: string) => JSON.parse(readFileSync(join(ROOT, 'assets', 'avatar-creator', sex, 'manifest.json'), 'utf8')) as CreatorManifest;

function both(key: string) {
  assert.ok(rawMessage('en', key), `en missing: ${key}`);
  assert.ok(rawMessage('tr', key), `tr missing: ${key}`);
}

describe('creator texts: every data id has English and Turkish text', () => {
  it('categories, slider groups and sliders', () => {
    for (const c of CREATOR_CATEGORIES) both(`avatarCreator.category.${c}`);
    for (const s of SLIDERS) {
      both(`avatarCreator.slider.${s.id}`);
      both(`avatarCreator.group.${s.group}`);
    }
  });
  it('every wardrobe item of both base models and every dress slot', () => {
    for (const sex of SEXES) {
      for (const [id, item] of Object.entries(manifest(sex).items)) {
        both(`avatarCreator.item.${id}`);
        if (!['hair', 'beard', 'underTop'].includes(item.slot)) both(`avatarCreator.group.${item.slot}`);
      }
    }
  });
  it('colours, presets, skins, expressions, clips and sexes', () => {
    for (const s of SKIN_TINTS) both(`avatarCreator.skinTint.${s.id}`);
    for (const s of HAIR_COLORS) both(`avatarCreator.hairColor.${s.id}`);
    for (const s of EYE_COLORS) both(`avatarCreator.eyeColor.${s.id}`);
    for (const s of CLOTHING_COLORS) both(`avatarCreator.clothingColor.${s.id}`);
    for (const id of Object.keys(FACE_PRESETS)) both(`avatarCreator.facePreset.${id}`);
    for (const id of Object.keys(BODY_PRESETS)) both(`avatarCreator.bodyPreset.${id}`);
    for (const sex of SEXES) {
      both(`avatarCreator.sex.${sex}`);
      for (const id of skinTexturesFor(sex)) both(`avatarCreator.skinTexture.${id.replace(/_(male|female)$/, '')}`);
    }
    for (const id of EXPRESSION_IDS) both(`avatarCreator.expression.${id}`);
    for (const c of CREATOR_CLIPS) both(`avatarCreator.clip.${CLIP_KEY[c]}`);
    assert.equal(BROW_STYLES.length, 12);
    both('avatarCreator.ui.browStyleN');
  });
  it('the eye colours offered are exactly the baked eye textures', () => {
    for (const sex of SEXES) assert.deepEqual(EYE_COLORS.map((c) => c.id).sort(), Object.keys(manifest(sex).variants.eyes).sort());
  });
});

describe('creator local store (device draft, favourites, camera angle)', () => {
  const cfg = createDefaultCreatorConfig('male');
  it('keeps at most 5 favourites and removes by id', () => {
    let s = { ...EMPTY_CREATOR_LOCAL };
    for (let i = 0; i < MAX_FAVOURITES; i++) {
      const next = addFavourite(s, cfg, `  Look   ${i} `, `2026-12-0${i + 1}T00:00:00Z`);
      assert.ok(next);
      s = { ...s, ...next };
    }
    assert.equal(s.favourites.length, MAX_FAVOURITES);
    assert.equal(s.favourites[0]!.name, 'Look 0');
    assert.equal(addFavourite(s, cfg, 'x', '2026-12-09T00:00:00Z'), null);
    s = { ...s, ...removeFavourite(s, s.favourites[1]!.id) };
    assert.equal(s.favourites.length, MAX_FAVOURITES - 1);
    assert.ok(!s.favourites.some((f) => f.name === 'Look 1'));
  });
  it('turns damaged stored data into a valid state', () => {
    assert.deepEqual(parseCreatorLocal(null), EMPTY_CREATOR_LOCAL);
    const s = parseCreatorLocal({ draft: { sex: 'female', heightCm: 999, morphs: { nose: 'x' } }, name: 42, favourites: [{ id: 1 }, { id: 'a', config: {} }], savedView: { yaw: 1, pitch: 9, zoom: 0 } });
    assert.equal(s.draft?.sex, 'female');
    assert.ok(s.draft!.heightCm <= 215);
    assert.equal(s.name, '');
    assert.equal(s.favourites.length, 1);
    assert.deepEqual(s.savedView, { yaw: 1, pitch: 0.6, zoom: 0.35 });
    assert.equal(cleanName('x'.repeat(80)).length, 40);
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
  const cfg = { ...createDefaultCreatorConfig('female'), heightCm: 171, morphs: { noseWidth: 0.4 } };
  it('stores settings JSON with the name, never geometry, and reads it back', () => {
    const doc = toStoredDocument(cfg, 'Ayşe');
    assert.equal(doc.name, 'Ayşe');
    assert.ok(JSON.stringify(doc).length < 2000);
    const back = fromStoredDocument(JSON.parse(JSON.stringify(doc)));
    assert.equal(back?.config.heightCm, 171);
    assert.equal(back?.config.morphs.noseWidth, 0.4);
    assert.equal(fromStoredDocument(null), null);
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
  it('demo mode keeps the look in memory', async () => {
    const svc = new MockCreatorConfigService();
    assert.ok((await svc.save({ userId: 'u', config: cfg, name: 'N' })).ok);
    const r = await svc.load('u');
    assert.ok(r.ok && r.value?.name === 'N' && r.value.config.heightCm === 171);
  });
});
