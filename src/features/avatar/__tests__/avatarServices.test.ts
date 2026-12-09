import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createDefaultAvatar, configsEqual, equipItem, snapshotLook, updateFace } from '../domain/avatarLogic.ts';
import type { AssetManifest } from '../domain/assetManifest.ts';
import { mapAvatarError } from '../errors.ts';
import { ManifestAvatarAssetService, MockAvatarService, MockOutfitService, MockSavedLooksService, MockThumbnailService } from '../services/mock/mockAvatarServices.ts';
import { SupabaseAvatarAssetService, SupabaseThumbnailService } from '../services/supabase/supabaseAssetAndThumbnail.ts';
import { SupabaseAvatarService, SupabaseOutfitService, SupabaseSavedLooksService, type DbClient } from '../services/supabase/supabaseAvatarService.ts';

import { FakeDb } from './fakeDb.ts';

const newDb = () =>
  new FakeDb({
    avatars: { ownerColumn: 'user_id', selectOwnerOnly: false, unique: ['user_id'] },
    avatar_saved_looks: { ownerColumn: 'user_id', selectOwnerOnly: true },
    user_favorites: { ownerColumn: 'user_id', selectOwnerOnly: true },
    avatar_assets: { ownerColumn: 'owner', selectOwnerOnly: false },
  });
const asClient = (db: FakeDb) => db as unknown as DbClient;
const male = () => createDefaultAvatar('masculine');
const codeOf = (r: { ok: boolean; error?: { code: string } }) => (r.ok ? 'ok' : r.error?.code);

describe('avatar creation and update (Supabase service)', () => {
  it('creates the avatar on first save and reloads the exact same character', async () => {
    const db = newDb();
    const service = new SupabaseAvatarService(asClient(db));
    const config = updateFace(male(), 'nose', 'broad');
    const saved = await service.saveAvatar({ userId: 'user-1', config });
    assert.equal(saved.ok, true);
    assert.deepEqual(db.log, ['select:avatars', 'insert:avatars']);
    assert.equal(db.tables.avatars?.length, 1);
    const loaded = await service.getAvatar('user-1');
    assert.ok(loaded.ok && loaded.value && configsEqual(loaded.value.config, config), 'reloaded config equals the saved one');
  });

  it('updates the existing row instead of creating a second one', async () => {
    const db = newDb();
    const service = new SupabaseAvatarService(asClient(db));
    await service.saveAvatar({ userId: 'user-1', config: male() });
    const second = await service.saveAvatar({ userId: 'user-1', config: updateFace(male(), 'lips', 'full') });
    assert.equal(second.ok && second.value.config.face.lips, 'full');
    assert.equal(db.tables.avatars?.length, 1);
    assert.ok(db.log.includes('update:avatars'));
  });

  it('never sends user_id when updating (the column is not updatable)', async () => {
    const db = newDb();
    const service = new SupabaseAvatarService(asClient(db));
    await service.saveAvatar({ userId: 'user-1', config: male() });
    const sent: Array<Record<string, unknown>> = [];
    const original = db.from;
    db.from = (table: string) => {
      const q = original(table);
      const update = q.update.bind(q);
      q.update = (patch: Record<string, unknown>) => {
        sent.push(patch);
        return update(patch);
      };
      return q;
    };
    await service.saveAvatar({ userId: 'user-1', config: updateFace(male(), 'chin', 'round') });
    assert.equal(sent.length, 1);
    assert.ok(!('user_id' in (sent[0] ?? {})));
  });

  it("unauthorised: another user's avatar cannot be changed", async () => {
    const db = newDb();
    db.seed('avatars', [{ id: 'a2', user_id: 'user-2', character_type: 'masculine', body_model_id: 'body.masculine.v1' }]);
    const result = await new SupabaseAvatarService(asClient(db)).saveAvatar({ userId: 'user-2', config: male() });
    assert.equal(codeOf(result), 'forbidden');
    assert.equal(db.tables.avatars?.[0]?.hair_config, undefined, 'nothing was written');
  });

  it('unauthorised: creating an avatar for someone else is refused', async () => {
    const db = newDb();
    const result = await new SupabaseAvatarService(asClient(db)).saveAvatar({ userId: 'user-2', config: male() });
    assert.equal(codeOf(result), 'forbidden');
    assert.equal(db.tables.avatars?.length ?? 0, 0);
  });

  it('rejects an invalid config before any network call', async () => {
    const db = newDb();
    const bad = male();
    bad.face.shape = 'cube';
    const result = await new SupabaseAvatarService(asClient(db)).saveAvatar({ userId: 'user-1', config: bad });
    assert.equal(codeOf(result), 'invalid_avatar');
    assert.deepEqual(db.log, []);
  });

  it('recovers when the row was created in parallel (unique violation on insert)', async () => {
    const db = newDb();
    const service = new SupabaseAvatarService(asClient(db));
    // The first lookup says "no avatar", then another device creates it before our insert.
    db.seed('avatars', [{ id: 'x', user_id: 'user-1', character_type: 'masculine', body_model_id: 'body.masculine.v1' }]);
    const original = db.from;
    let lookups = 0;
    db.from = (table: string) => {
      const q = original(table);
      if (table === 'avatars' && lookups === 0) {
        lookups += 1;
        q.maybeSingle = () => Promise.resolve({ data: null, error: null }) as never;
      }
      return q;
    };
    const result = await service.saveAvatar({ userId: 'user-1', config: updateFace(male(), 'nose', 'pointed') });
    assert.equal(result.ok && result.value.config.face.nose, 'pointed');
    assert.equal(db.tables.avatars?.length, 1);
  });

  it('empty state: no avatar yet is null, not an error', async () => {
    assert.deepEqual(await new SupabaseAvatarService(asClient(newDb())).getAvatar('user-1'), { ok: true, value: null });
  });

  it('network failures are reported, whether returned or thrown, and nothing is reported as saved', async () => {
    const db = newDb();
    const service = new SupabaseAvatarService(asClient(db));
    db.nextError = { message: 'TypeError: Network request failed' };
    assert.equal(codeOf(await service.getAvatar('user-1')), 'network');
    db.throwNetwork = true;
    assert.equal(codeOf(await service.saveAvatar({ userId: 'user-1', config: male() })), 'network');
    assert.equal(db.tables.avatars?.length ?? 0, 0);
  });

  it('repairs a damaged stored row instead of crashing', async () => {
    const db = newDb();
    db.seed('avatars', [{ id: 'a', user_id: 'user-1', character_type: 'feminine', body_model_id: 'body.feminine.v1', face_config: 'garbage', hair_config: null, outfit_config: { slots: 5 } }]);
    const loaded = await new SupabaseAvatarService(asClient(db)).getAvatar('user-1');
    assert.equal(loaded.ok && loaded.value?.config.characterType, 'feminine');
  });

  it("sets the thumbnail, and refuses someone else's avatar", async () => {
    const db = newDb();
    const service = new SupabaseAvatarService(asClient(db));
    await service.saveAvatar({ userId: 'user-1', config: male() });
    assert.equal((await service.setThumbnail({ userId: 'user-1', thumbnailUrl: 'https://x/t.png' })).ok, true);
    assert.equal(db.tables.avatars?.[0]?.thumbnail_url, 'https://x/t.png');
    db.seed('avatars', [{ id: 'a2', user_id: 'user-2' }]);
    assert.equal(codeOf(await service.setThumbnail({ userId: 'user-2', thumbnailUrl: 'https://x/t.png' })), 'forbidden');
  });
});

describe('outfit changes persist with the avatar', () => {
  it('a changed outfit is stored and returns after reload, other pieces untouched', async () => {
    const db = newDb();
    const service = new SupabaseAvatarService(asClient(db));
    const r = equipItem(male(), 'top.hoodie', 'green');
    assert.ok(r.ok);
    if (!r.ok) return;
    await service.saveAvatar({ userId: 'user-1', config: r.config });
    const loaded = await service.getAvatar('user-1');
    assert.equal(loaded.ok && loaded.value?.config.outfit.slots.top?.itemId, 'top.hoodie');
    assert.equal(loaded.ok && loaded.value?.config.outfit.slots.top?.colorId, 'green');
    assert.ok(loaded.ok && loaded.value?.config.outfit.slots.bottom, 'bottom was not removed');
  });
});

describe('saved looks', () => {
  const lookOf = () => {
    const r = equipItem(male(), 'top.hoodie', 'orange');
    return snapshotLook(r.ok ? r.config : male());
  };

  it('saves a look, trims the name, lists newest first', async () => {
    const db = newDb();
    const service = new SupabaseSavedLooksService(asClient(db));
    const saved = await service.save({ userId: 'user-1', name: '  Party ', look: lookOf(), configVersion: 1 });
    assert.equal(saved.ok && saved.value.name, 'Party');
    await service.save({ userId: 'user-1', name: 'Work', look: lookOf(), configVersion: 1 });
    const list = await service.list('user-1');
    assert.equal(list.ok && list.value.length, 2);
    assert.equal(list.ok && list.value[0]?.outfit.slots.top?.colorId, 'orange');
  });

  it('rejects empty and over-long names without a network call', async () => {
    const db = newDb();
    const service = new SupabaseSavedLooksService(asClient(db));
    for (const name of ['', '   ', 'x'.repeat(41)]) {
      assert.equal(codeOf(await service.save({ userId: 'user-1', name, look: lookOf(), configVersion: 1 })), 'invalid_name');
    }
    assert.deepEqual(db.log, []);
  });

  it('reports the server-side limit with a clear code', async () => {
    const db = newDb();
    db.nextError = { code: 'P0001', message: 'too_many_looks' };
    const r = await new SupabaseSavedLooksService(asClient(db)).save({ userId: 'user-1', name: 'One more', look: lookOf(), configVersion: 1 });
    assert.equal(codeOf(r), 'too_many_looks');
  });

  it("delete removes only the caller's own look", async () => {
    const db = newDb();
    db.seed('avatar_saved_looks', [
      { id: 'l1', user_id: 'user-1', name: 'a' },
      { id: 'l2', user_id: 'user-2', name: 'b' },
    ]);
    const service = new SupabaseSavedLooksService(asClient(db));
    await service.remove({ userId: 'user-1', lookId: 'l1' });
    await service.remove({ userId: 'user-1', lookId: 'l2' });
    assert.deepEqual(db.tables.avatar_saved_looks?.map((r) => r.id), ['l2']);
  });

  it("empty state, and another user's looks are invisible", async () => {
    const db = newDb();
    db.seed('avatar_saved_looks', [{ id: 'l2', user_id: 'user-2', name: 'b', created_at: 'x' }]);
    assert.deepEqual(await new SupabaseSavedLooksService(asClient(db)).list('user-2'), { ok: true, value: [] });
  });

  it('network errors are reported', async () => {
    const db = newDb();
    db.throwNetwork = true;
    assert.equal(codeOf(await new SupabaseSavedLooksService(asClient(db)).list('user-1')), 'network');
  });
});

describe('favourites', () => {
  it('adds, lists and removes favourites; adding twice is fine', async () => {
    const db = newDb();
    const service = new SupabaseOutfitService(asClient(db));
    await service.setFavorite({ userId: 'user-1', itemId: 'top.tee', favorite: true });
    assert.deepEqual(await service.listFavoriteIds('user-1'), { ok: true, value: ['top.tee'] });
    db.nextError = { code: '23505', message: 'duplicate key' };
    assert.equal((await service.setFavorite({ userId: 'user-1', itemId: 'top.tee', favorite: true })).ok, true);
    await service.setFavorite({ userId: 'user-1', itemId: 'top.tee', favorite: false });
    assert.deepEqual(await service.listFavoriteIds('user-1'), { ok: true, value: [] });
  });
});

describe('asset registry and thumbnails', () => {
  it('lists packs with their licence', async () => {
    const db = newDb();
    db.seed('avatar_assets', [{ id: 'pack/a1', name: 'A', version: '1', status: 'active', format: 'svg', license: 'Original', source_url: null, kind: 'pack', owner: 'x' }]);
    const r = await new SupabaseAvatarAssetService(db as never).listPacks();
    assert.equal(r.ok && r.value[0]?.license, 'Original');
  });

  it('the bundled manifest provides the offline/demo registry', async () => {
    const manifest: AssetManifest = { schemaVersion: 1, packs: [{ id: 'pack/x1', name: 'X', version: '1', status: 'planned', renderer: 'three', license: { id: 'CC0-1.0', name: 'CC0', url: null, verified: false }, source: 'https://example.com', files: [] }] };
    const r = await new ManifestAvatarAssetService(manifest).listPacks();
    assert.deepEqual(r.ok && [r.value[0]?.format, r.value[0]?.status], ['glb', 'planned']);
  });

  const setup = (status: number, token: string | null = 'tok') => {
    const seen: Array<{ url: string; headers: Record<string, string> }> = [];
    const service = new SupabaseThumbnailService({
      supabaseUrl: 'https://p.supabase.co/',
      anonKey: 'anon',
      getAccessToken: () => Promise.resolve(token),
      upload: (req) => {
        seen.push({ url: req.url, headers: req.headers });
        return status === -1 ? Promise.reject(new TypeError('Network request failed')) : Promise.resolve({ status, body: '' });
      },
      now: () => 99,
    });
    return { service, seen };
  };
  const png = { uri: 'file:///t.png', sizeBytes: 5000 };

  it("uploads the thumbnail into the user's own folder", async () => {
    const { service, seen } = setup(200);
    const r = await service.upload({ userId: 'u1', image: png });
    assert.deepEqual(r.ok && r.value, { path: 'u1/99.png', publicUrl: 'https://p.supabase.co/storage/v1/object/public/avatar-thumbnails/u1/99.png' });
    assert.equal(seen[0]?.url, 'https://p.supabase.co/storage/v1/object/avatar-thumbnails/u1/99.png');
    assert.equal(seen[0]?.headers.Authorization, 'Bearer tok');
  });

  it('maps refusals, lost connections, size and missing sign-in', async () => {
    const cases: Array<[number, string]> = [[403, 'forbidden'], [401, 'forbidden'], [500, 'upload_failed'], [0, 'network'], [-1, 'network']];
    for (const [status, code] of cases) {
      assert.equal(codeOf(await setup(status).service.upload({ userId: 'u1', image: png })), code, `status ${status}`);
    }
    assert.equal(codeOf(await setup(200).service.upload({ userId: 'u1', image: { ...png, sizeBytes: 2 * 1024 * 1024 } })), 'file_too_large');
    assert.equal(codeOf(await setup(200, null).service.upload({ userId: 'u1', image: png })), 'not_signed_in');
  });
});

describe('demo mode (mock services)', () => {
  it('creates, updates and reloads an avatar in memory, per user', async () => {
    const mock = new MockAvatarService();
    assert.deepEqual(await mock.getAvatar('demo'), { ok: true, value: null });
    await mock.saveAvatar({ userId: 'demo', config: male() });
    await mock.saveAvatar({ userId: 'demo', config: updateFace(male(), 'nose', 'broad') });
    const loaded = await mock.getAvatar('demo');
    assert.equal(loaded.ok && loaded.value?.config.face.nose, 'broad');
    assert.deepEqual(await mock.getAvatar('other'), { ok: true, value: null });
  });

  it('validates like the real service', async () => {
    const bad = male();
    bad.hair.style = 'nope';
    assert.equal(codeOf(await new MockAvatarService().saveAvatar({ userId: 'demo', config: bad })), 'invalid_avatar');
  });

  it('mock looks, favourites and thumbnails behave', async () => {
    const looks = new MockSavedLooksService();
    const look = snapshotLook(male());
    await looks.save({ userId: 'd', name: 'A', look, configVersion: 1 });
    const listed = await looks.list('d');
    assert.equal(listed.ok && listed.value.length, 1);
    assert.equal(codeOf(await looks.save({ userId: 'd', name: '', look, configVersion: 1 })), 'invalid_name');
    for (let i = 0; i < 29; i += 1) await looks.save({ userId: 'd', name: `l${i}`, look, configVersion: 1 });
    assert.equal(codeOf(await looks.save({ userId: 'd', name: 'x', look, configVersion: 1 })), 'too_many_looks');
    const favs = new MockOutfitService();
    await favs.setFavorite({ userId: 'd', itemId: 'top.tee', favorite: true });
    assert.deepEqual(await favs.listFavoriteIds('d'), { ok: true, value: ['top.tee'] });
    const thumb = await new MockThumbnailService().upload({ userId: 'd', image: { uri: 'file:///x.png', sizeBytes: 1 } });
    assert.equal(thumb.ok && thumb.value.publicUrl, 'file:///x.png');
  });
});

describe('error mapping', () => {
  it('maps database, rate and network errors without leaking raw messages', () => {
    assert.equal(mapAvatarError({ code: '23514', message: 'violates check constraint "avatars_configs_small"' }).code, 'invalid_avatar');
    assert.equal(mapAvatarError({ code: '42501', message: 'permission denied' }).code, 'forbidden');
    assert.equal(mapAvatarError({ message: 'Failed to fetch' }).code, 'network');
    const unknown = mapAvatarError({ code: 'XX000', message: 'internal stack trace' });
    assert.equal(unknown.code, 'unknown');
    assert.ok(!unknown.message.includes('stack trace'));
  });
});
