import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MockProfileService } from '../services/mock/mockProfileService.ts';
import { MockPrivacySettingsService, MockUserSettingsService } from '../services/mock/mockSettingsServices.ts';
import { SupabasePrivacySettingsService, toPrivacySettings } from '../services/supabase/supabasePrivacySettingsService.ts';
import { SupabaseProfileService, type DbClient } from '../services/supabase/supabaseProfileService.ts';
import { SupabaseUserSettingsService } from '../services/supabase/supabaseUserSettingsService.ts';
import type { Profile } from '../types/index.ts';

import { FakeDb } from './fakes.ts';

const row = (id: string, username: string, extra: Record<string, unknown> = {}) => ({
  id,
  username,
  display_name: username.toUpperCase(),
  bio: null,
  avatar_url: null,
  cover_url: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  ...extra,
});

function profileSetup() {
  const db = new FakeDb({ profiles: 'id' });
  db.owner = 'me';
  db.seed('profiles', [row('me', 'alex'), row('other', 'sam')]);
  return { db, service: new SupabaseProfileService(db as unknown as DbClient) };
}

describe('profile creation and reading', () => {
  it('reads and maps a profile', async () => {
    const { service } = profileSetup();
    const result = await service.getProfile('me');
    assert.deepEqual(result.ok && [result.value?.username, result.value?.displayName, result.value?.avatarUrl], ['alex', 'ALEX', null]);
  });
  it('returns null for a missing or hidden profile (RLS hides it, it does not error)', async () => {
    const { service } = profileSetup();
    assert.deepEqual(await service.getProfile('nobody'), { ok: true, value: null });
  });
  it('looks a profile up by username, case-insensitively', async () => {
    const { service } = profileSetup();
    const result = await service.getProfileByUsername(' @SAM ');
    assert.equal(result.ok && result.value?.id, 'other');
  });
});

describe('a page that is for friends only', () => {
  const found = (username: string) => [{ user_id: 'u', username, display_name: 'Sam', avatar_url: null, relation: 'none', mutual: 2 }];
  it('still has a name, a picture and the friends we share', async () => {
    const { db, service } = profileSetup();
    db.rpcResults.search_users = found('sam');
    assert.deepEqual(await service.card(' @SAM '), { ok: true, value: { id: 'u', username: 'sam', displayName: 'Sam', avatarUrl: null, mutual: 2 } });
  });
  it('is never taken from somebody whose name only begins like it', async () => {
    const { db, service } = profileSetup();
    db.rpcResults.search_users = found('samantha');
    assert.deepEqual(await service.card('sam'), { ok: true, value: null });
  });
});

describe('profile update', () => {
  it('updates the own profile and trims input', async () => {
    const { service, db } = profileSetup();
    const result = await service.updateProfile('me', { displayName: '  Alexandra ', bio: '  hi  ' });
    assert.equal(result.ok && result.value.displayName, 'Alexandra');
    assert.equal(db.tables.profiles?.[0]?.bio, 'hi');
  });

  it('clears the bio when empty', async () => {
    const { service } = profileSetup();
    const result = await service.updateProfile('me', { bio: '   ' });
    assert.equal(result.ok && result.value.bio, null);
  });

  it('unauthorised: changing someone else\'s profile is refused, never reported as success', async () => {
    const { service, db } = profileSetup();
    const result = await service.updateProfile('other', { displayName: 'Hacked' });
    assert.equal(!result.ok && result.error.code, 'forbidden');
    assert.equal(db.tables.profiles?.[1]?.display_name, 'SAM');
  });

  it('rejects invalid input before any network call', async () => {
    const { service, db } = profileSetup();
    db.log.length = 0;
    for (const update of [{ username: 'ab' }, { username: 'admin' }, { displayName: '' }, { bio: 'x'.repeat(281) }]) {
      const result = await service.updateProfile('me', update);
      assert.equal(result.ok, false);
    }
    assert.deepEqual(db.log, []);
  });

  it('refuses an empty update', async () => {
    const { service } = profileSetup();
    const result = await service.updateProfile('me', {});
    assert.equal(!result.ok && result.error.code, 'nothing_to_update');
  });

  it('sends a normalised username', async () => {
    const { service, db } = profileSetup();
    await service.updateProfile('me', { username: '  New_Name ' });
    assert.equal(db.tables.profiles?.[0]?.username, 'new_name');
  });

  it('duplicate username from the database -> username_taken', async () => {
    const { service, db } = profileSetup();
    db.nextError = { code: '23505', message: 'duplicate key value violates unique constraint "profiles_username_key"' };
    const result = await service.updateProfile('me', { username: 'sam' });
    assert.equal(!result.ok && result.error.code, 'username_taken');
  });

  it('network failures (returned or thrown) are reported, not swallowed', async () => {
    const { service, db } = profileSetup();
    db.nextError = { code: '', message: 'TypeError: Network request failed' };
    assert.equal((await service.updateProfile('me', { bio: 'x' }) as { error: { code: string } }).error.code, 'network');
    db.throwNetwork = true;
    assert.equal((await service.getProfile('me') as { error: { code: string } }).error.code, 'network');
  });
});

describe('unique usernames', () => {
  it('asks the database function and returns its answer', async () => {
    const { service, db } = profileSetup();
    db.rpcResults.username_available = false;
    assert.deepEqual(await service.isUsernameAvailable('sam'), { ok: true, value: false });
    db.rpcResults.username_available = true;
    assert.deepEqual(await service.isUsernameAvailable('fresh_name'), { ok: true, value: true });
  });
  it('treats invalid names as unavailable without calling the network', async () => {
    const { service, db } = profileSetup();
    assert.deepEqual(await service.isUsernameAvailable('a b'), { ok: true, value: false });
    assert.deepEqual(db.log, []);
  });

  it('mock service: unique, case-insensitive, and own name stays updatable', async () => {
    const seed = (id: string, username: string): Profile => ({ id, username, displayName: null, bio: null, avatarUrl: null, coverUrl: null, createdAt: '', updatedAt: '' });
    const mock = new MockProfileService([seed('a', 'alex'), seed('b', 'sam')]);
    assert.deepEqual(await mock.isUsernameAvailable('ALEX'), { ok: true, value: false });
    assert.deepEqual(await mock.isUsernameAvailable('free_one'), { ok: true, value: true });
    const taken = await mock.updateProfile('a', { username: 'Sam' });
    assert.equal(!taken.ok && taken.error.code, 'username_taken');
    const renamed = await mock.updateProfile('a', { username: 'Alexander' });
    assert.equal(renamed.ok && renamed.value.username, 'alexander');
    const stranger = await mock.updateProfile('ghost', { bio: 'x' });
    assert.equal(!stranger.ok && stranger.error.code, 'forbidden');
  });
});

function settingsSetup() {
  const db = new FakeDb({ user_settings: 'user_id', user_privacy_settings: 'user_id' });
  db.owner = 'me';
  db.seed('user_settings', [
    { user_id: 'me', theme: 'dark', language: 'en', notification_preferences: { push: true, mentions: false, friend_requests: true, venue_invites: true }, updated_at: 't' },
    { user_id: 'other', theme: 'dark', language: 'en', notification_preferences: {}, updated_at: 't' },
  ]);
  db.seed('user_privacy_settings', [
    { user_id: 'me', profile_visibility: 'friends', show_online_status: false, allow_friend_requests: true, allow_messages: 'friends', updated_at: 't' },
    { user_id: 'other', profile_visibility: 'friends', show_online_status: false, allow_friend_requests: true, allow_messages: 'friends', updated_at: 't' },
  ]);
  return { db, settings: new SupabaseUserSettingsService(db as unknown as DbClient), privacy: new SupabasePrivacySettingsService(db as unknown as DbClient) };
}

describe('who sees my frame', () => {
  it('is everybody until the person says otherwise', () => {
    const row = { profile_visibility: 'friends', show_online_status: false, allow_friend_requests: true, allow_messages: 'friends', updated_at: 't' };
    assert.equal(toPrivacySettings(row).showFrame, true);
    assert.equal(toPrivacySettings({ ...row, show_frame: false }).showFrame, false);
  });
});

describe('user settings', () => {
  it('reads settings and maps notification keys to camelCase', async () => {
    const { settings } = settingsSetup();
    const result = await settings.get('me');
    assert.equal(result.ok && result.value.notificationPreferences.mentions, false);
    assert.equal(result.ok && result.value.notificationPreferences.gameInvites, true, 'a switch the row does not know yet is on');
    assert.equal(result.ok && result.value.notificationPreferences.friendRequests, true);
  });
  it('creates a missing row with defaults (repairs accounts that predate the sign-up trigger)', async () => {
    const { settings, db } = settingsSetup();
    db.tables.user_settings = [];
    db.tables.user_settings.push();
    const result = await settings.get('me');
    assert.equal(result.ok, true);
    assert.deepEqual(db.log.slice(-2), ['select:user_settings', 'insert:user_settings']);
  });
  it('updates own settings and writes notification keys in snake_case', async () => {
    const { settings, db } = settingsSetup();
    const result = await settings.update('me', { theme: 'light', notificationPreferences: { push: false, messages: true, groups: false, communities: true, mentions: true, friendRequests: false, venueInvites: true, gameInvites: false, eventReminders: false, posts: true, rewards: true } });
    assert.equal(result.ok && result.value.theme, 'light');
    assert.deepEqual(db.tables.user_settings?.[0]?.notification_preferences, { push: false, messages: true, groups: false, communities: true, mentions: true, friend_requests: false, venue_invites: true, game_invites: false, event_reminders: false, posts: true, rewards: true });
  });
  it('unauthorised: cannot change another user\'s settings', async () => {
    const { settings, db } = settingsSetup();
    const result = await settings.update('other', { theme: 'light' });
    assert.equal(!result.ok && result.error.code, 'forbidden');
    assert.equal(db.tables.user_settings?.[1]?.theme, 'dark');
  });
  it('rejects an invalid theme before the network', async () => {
    const { settings, db } = settingsSetup();
    db.log.length = 0;
    const result = await settings.update('me', { theme: 'neon' as never });
    assert.equal(result.ok, false);
    assert.deepEqual(db.log, []);
  });
  it('mock service keeps defaults and per-user changes', async () => {
    const mock = new MockUserSettingsService();
    assert.equal((await mock.get('a')).ok && (await mock.get('a') as { value: { theme: string } }).value.theme, 'dark');
    await mock.update('a', { theme: 'light' });
    assert.equal((await mock.get('a') as { value: { theme: string } }).value.theme, 'light');
    assert.equal((await mock.get('b') as { value: { theme: string } }).value.theme, 'dark');
  });
});

describe('privacy settings', () => {
  it('defaults are restrictive (mock mirrors the database defaults)', async () => {
    const result = await new MockPrivacySettingsService().get('a');
    assert.deepEqual(result.ok && [result.value.profileVisibility, result.value.showOnlineStatus, result.value.allowMessages], ['friends', false, 'friends']);
  });
  it('reads and maps privacy settings; unknown stored values fall back to the restrictive default', async () => {
    const { privacy, db } = settingsSetup();
    db.tables.user_privacy_settings![0]!.profile_visibility = 'weird';
    const result = await privacy.get('me');
    assert.equal(result.ok && result.value.profileVisibility, 'friends');
  });
  it('updates own privacy settings', async () => {
    const { privacy } = settingsSetup();
    const result = await privacy.update('me', { profileVisibility: 'public', showOnlineStatus: true, allowMessages: 'nobody' });
    assert.deepEqual(result.ok && [result.value.profileVisibility, result.value.showOnlineStatus, result.value.allowMessages], ['public', true, 'nobody']);
  });
  it('unauthorised: cannot change another user\'s privacy', async () => {
    const { privacy, db } = settingsSetup();
    const result = await privacy.update('other', { profileVisibility: 'public' });
    assert.equal(!result.ok && result.error.code, 'forbidden');
    assert.equal(db.tables.user_privacy_settings?.[1]?.profile_visibility, 'friends');
  });
  it('rejects values outside the allowed sets', async () => {
    const { privacy } = settingsSetup();
    assert.equal((await privacy.update('me', { profileVisibility: 'everyone' as never })).ok, false);
    assert.equal((await privacy.update('me', { allowMessages: 'public' as never })).ok, false);
  });
});
