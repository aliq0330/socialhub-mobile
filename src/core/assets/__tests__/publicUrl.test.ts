import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { assetPathFromUrl, publicAssetUrl } from '../publicUrl.ts';

const SUPA = { supabaseUrl: 'https://proj.supabase.co' };
const CDN = { supabaseUrl: 'https://proj.supabase.co', assetBaseUrl: 'https://cdn.example.com/files/' };

describe('publicAssetUrl', () => {
  it('builds the same address Supabase Storage gives today', () => {
    assert.equal(publicAssetUrl(SUPA, 'avatars', 'u1/1700-rnd.png'), 'https://proj.supabase.co/storage/v1/object/public/avatars/u1/1700-rnd.png');
  });

  it('ignores a trailing slash on the base', () => {
    assert.equal(publicAssetUrl({ supabaseUrl: 'https://proj.supabase.co//' }, 'avatars', 'a.png'), 'https://proj.supabase.co/storage/v1/object/public/avatars/a.png');
  });

  it('switches every address to the CDN when one is configured', () => {
    assert.equal(publicAssetUrl(CDN, 'avatars', 'u1/a.png'), 'https://cdn.example.com/files/avatars/u1/a.png');
    assert.equal(publicAssetUrl({ ...CDN, assetBaseUrl: '' }, 'avatars', 'u1/a.png'), 'https://proj.supabase.co/storage/v1/object/public/avatars/u1/a.png');
    assert.equal(publicAssetUrl({ ...CDN, assetBaseUrl: null }, 'avatars', 'u1/a.png'), 'https://proj.supabase.co/storage/v1/object/public/avatars/u1/a.png');
  });

  it('encodes each path segment but keeps the slashes', () => {
    assert.equal(publicAssetUrl(SUPA, 'avatars', 'u 1/ça ğ.png'), 'https://proj.supabase.co/storage/v1/object/public/avatars/u%201/%C3%A7a%20%C4%9F.png');
  });
});

describe('assetPathFromUrl', () => {
  it('reads the path back from a Supabase address', () => {
    assert.equal(assetPathFromUrl(SUPA, 'avatars', 'https://proj.supabase.co/storage/v1/object/public/avatars/u1/a.png?t=3'), 'u1/a.png');
  });

  it('reads a CDN address and still recognises the old Supabase one', () => {
    assert.equal(assetPathFromUrl(CDN, 'avatars', 'https://cdn.example.com/files/avatars/u1/a.png'), 'u1/a.png');
    assert.equal(assetPathFromUrl(CDN, 'avatars', 'https://proj.supabase.co/storage/v1/object/public/avatars/u1/old.png'), 'u1/old.png');
  });

  it('round-trips an encoded path', () => {
    const url = publicAssetUrl(CDN, 'profile-covers', 'u 1/ç.png');
    assert.equal(assetPathFromUrl(CDN, 'profile-covers', url), 'u 1/ç.png');
  });

  it('refuses other hosts, other buckets, empty paths and junk', () => {
    assert.equal(assetPathFromUrl(SUPA, 'avatars', 'https://evil.example.com/storage/v1/object/public/avatars/u1/a.png'), null);
    assert.equal(assetPathFromUrl(SUPA, 'avatars', 'https://proj.supabase.co/storage/v1/object/public/profile-covers/u1/a.png'), null);
    assert.equal(assetPathFromUrl(SUPA, 'avatars', 'https://proj.supabase.co/storage/v1/object/public/avatars/'), null);
    assert.equal(assetPathFromUrl(SUPA, 'avatars', 'https://proj.supabase.co.evil.com/storage/v1/object/public/avatars/a.png'), null);
    assert.equal(assetPathFromUrl(SUPA, 'avatars', null), null);
    assert.equal(assetPathFromUrl(SUPA, 'avatars', ''), null);
    assert.equal(assetPathFromUrl(SUPA, 'avatars', 'https://proj.supabase.co/storage/v1/object/public/avatars/%E0%A4%A'), null);
  });
});
