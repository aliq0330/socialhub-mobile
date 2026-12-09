import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MockStorageService } from '../services/mock/mockStorageService.ts';
import { SupabaseStorageService, type StorageClient, type UploadRequest, type UploadTransport } from '../services/supabase/supabaseStorageService.ts';

const URL_BASE = 'https://proj.supabase.co';
const png = { uri: 'file:///photo.png', mimeType: 'image/png', sizeBytes: 1000 };

function setup(transport: UploadTransport, options: { signedIn?: boolean; removeError?: boolean } = {}) {
  const removed: Array<{ bucket: string; paths: string[] }> = [];
  const client = {
    auth: { getSession: () => Promise.resolve({ data: { session: options.signedIn === false ? null : { access_token: 'tok' } }, error: null }) },
    storage: {
      from: (bucket: string) => ({
        getPublicUrl: (path: string) => ({ data: { publicUrl: `${URL_BASE}/storage/v1/object/public/${bucket}/${path}` } }),
        remove: (paths: string[]) => {
          removed.push({ bucket, paths });
          return Promise.resolve({ error: options.removeError ? { message: 'x' } : null });
        },
      }),
    },
  } as unknown as StorageClient;
  const service = new SupabaseStorageService({ client, supabaseUrl: URL_BASE, anonKey: 'anon', transport, now: () => 1700, random: () => 'rnd' });
  return { service, removed };
}
const okTransport: UploadTransport = (req) => {
  req.onProgress?.(0.5);
  return Promise.resolve({ status: 200, body: '{}' });
};

describe('profile photo upload', () => {
  it('uploads to <bucket>/<user id>/<unique file> and returns the public URL', async () => {
    let seen: UploadRequest | null = null;
    const { service } = setup((req) => {
      seen = req;
      return okTransport(req);
    });
    const progress: number[] = [];
    const result = await service.uploadImage({ kind: 'avatar', userId: 'u1', image: png, onProgress: (f) => progress.push(f) });
    assert.deepEqual(result.ok && result.value, {
      bucket: 'avatars',
      path: 'u1/1700-rnd.png',
      publicUrl: `${URL_BASE}/storage/v1/object/public/avatars/u1/1700-rnd.png`,
    });
    assert.equal(seen!.url, `${URL_BASE}/storage/v1/object/avatars/u1/1700-rnd.png`);
    assert.equal(seen!.headers.Authorization, 'Bearer tok');
    assert.equal(seen!.headers['x-upsert'], 'false');
    assert.deepEqual(progress, [0.5, 1]);
  });

  it('uses the covers bucket for cover photos', async () => {
    const { service } = setup(okTransport);
    const result = await service.uploadImage({ kind: 'cover', userId: 'u1', image: png });
    assert.equal(result.ok && result.value.bucket, 'profile-covers');
  });

  it('rejects wrong file types and oversize files before sending anything', async () => {
    let sent = 0;
    const { service } = setup((req) => {
      sent += 1;
      return okTransport(req);
    });
    const gif = await service.uploadImage({ kind: 'avatar', userId: 'u1', image: { ...png, mimeType: 'image/gif' } });
    const big = await service.uploadImage({ kind: 'avatar', userId: 'u1', image: { ...png, sizeBytes: 6 * 1024 * 1024 } });
    assert.equal(!gif.ok && gif.error.code, 'invalid_image');
    assert.equal(!big.ok && big.error.code, 'invalid_image');
    assert.equal(sent, 0);
  });

  it('requires a signed-in session', async () => {
    const { service } = setup(okTransport, { signedIn: false });
    const result = await service.uploadImage({ kind: 'avatar', userId: 'u1', image: png });
    assert.equal(!result.ok && result.error.code, 'not_signed_in');
  });

  it('maps server refusals: other user\'s folder (403), too large (413), wrong type (415)', async () => {
    const expectations: Array<[number, string]> = [[403, 'forbidden'], [401, 'forbidden'], [413, 'file_too_large'], [415, 'invalid_file_type'], [500, 'upload_failed']];
    for (const [status, code] of expectations) {
      const { service } = setup(() => Promise.resolve({ status, body: '' }));
      const result = await service.uploadImage({ kind: 'avatar', userId: 'u1', image: png });
      assert.equal(!result.ok && result.error.code, code, `status ${status}`);
    }
  });

  it('upload failure from a lost connection is a network error and reports no success', async () => {
    const thrown = setup(() => Promise.reject(new TypeError('Network request failed')));
    const zero = setup(() => Promise.resolve({ status: 0, body: '' }));
    for (const { service } of [thrown, zero]) {
      const progress: number[] = [];
      const result = await service.uploadImage({ kind: 'avatar', userId: 'u1', image: png, onProgress: (f) => progress.push(f) });
      assert.equal(!result.ok && result.error.code, 'network');
      assert.ok(!progress.includes(1));
    }
  });
});

describe('deleting and replacing photos', () => {
  it('deletes only inside the user\'s own folder', async () => {
    const { service, removed } = setup(okTransport);
    const own = await service.deleteImage({ kind: 'avatar', userId: 'u1', path: 'u1/old.png' });
    const foreign = await service.deleteImage({ kind: 'avatar', userId: 'u1', path: 'u2/old.png' });
    const sneaky = await service.deleteImage({ kind: 'avatar', userId: 'u1', path: 'u1x/old.png' });
    assert.equal(own.ok, true);
    assert.equal(!foreign.ok && foreign.error.code, 'forbidden');
    assert.equal(!sneaky.ok && sneaky.error.code, 'forbidden');
    assert.deepEqual(removed, [{ bucket: 'avatars', paths: ['u1/old.png'] }]);
  });

  it('extracts the old file path from a public URL of this project only', () => {
    const { service } = setup(okTransport);
    assert.equal(service.pathFromPublicUrl('avatar', `${URL_BASE}/storage/v1/object/public/avatars/u1/a.png?t=1`), 'u1/a.png');
    assert.equal(service.pathFromPublicUrl('avatar', 'https://evil.example.com/storage/v1/object/public/avatars/u1/a.png'), null);
    assert.equal(service.pathFromPublicUrl('cover', `${URL_BASE}/storage/v1/object/public/avatars/u1/a.png`), null);
    assert.equal(service.pathFromPublicUrl('avatar', null), null);
  });

  it('reports a failed delete without throwing', async () => {
    const { service } = setup(okTransport, { removeError: true });
    const result = await service.deleteImage({ kind: 'avatar', userId: 'u1', path: 'u1/a.png' });
    assert.equal(!result.ok && result.error.code, 'delete_failed');
  });
});

describe('demo mode storage', () => {
  it('validates, then keeps the local file reference and uploads nothing', async () => {
    const mock = new MockStorageService();
    const good = await mock.uploadImage({ kind: 'avatar', userId: 'demo', image: png });
    assert.equal(good.ok && good.value.publicUrl, png.uri);
    const bad = await mock.uploadImage({ kind: 'avatar', userId: 'demo', image: { ...png, mimeType: 'text/plain' } });
    assert.equal(bad.ok, false);
  });
});
