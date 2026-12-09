import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createDefaultAvatar, equipItem } from '../domain/avatarLogic.ts';
import {
  EMPTY_DRAFT_STATE,
  markOnboardingSkipped,
  parsePersisted,
  putDraft,
  readDraft,
  removeDraft,
  shouldPromptOnboarding,
} from '../store/draftLogic.ts';

describe('avatar local draft', () => {
  const a = createDefaultAvatar('masculine');
  const b = createDefaultAvatar('feminine');

  it('stores drafts per user without touching others', () => {
    let s = putDraft(EMPTY_DRAFT_STATE, 'u1', a, 't1');
    s = putDraft(s, 'u2', b, 't2');
    assert.equal(readDraft(s, 'u1')?.config.characterType, 'masculine');
    assert.equal(readDraft(s, 'u2')?.config.characterType, 'feminine');
    s = removeDraft(s, 'u1');
    assert.equal(readDraft(s, 'u1'), null);
    assert.equal(readDraft(s, 'u2')?.savedAt, 't2');
  });

  it('removing a missing draft returns the same state', () => {
    assert.equal(removeDraft(EMPTY_DRAFT_STATE, 'nobody'), EMPTY_DRAFT_STATE);
  });

  it('survives a round trip through JSON (what AsyncStorage does) and keeps worn items', () => {
    const equipped = equipItem(a, 'top.tee');
    assert.ok(equipped.ok);
    const s = putDraft(EMPTY_DRAFT_STATE, 'u1', equipped.config, 't');
    const restored = parsePersisted(JSON.parse(JSON.stringify(s)));
    assert.equal(readDraft(restored, 'u1')?.config.outfit.slots.top?.itemId, 'top.tee');
  });

  it('repairs a draft from an older or damaged save instead of crashing', () => {
    const damaged = { drafts: { u1: { config: { characterType: 'feminine', hair: { style: 'does-not-exist' } }, savedAt: 't' } }, onboardingSkipped: {} };
    const draft = readDraft(parsePersisted(damaged), 'u1');
    assert.ok(draft);
    assert.equal(draft.config.characterType, 'feminine');
    assert.notEqual(draft.config.hair.style, '');
  });

  it('turns unexpected persisted data into an empty state', () => {
    for (const junk of [null, undefined, 5, 'x', [], { drafts: 3, onboardingSkipped: 'no' }]) {
      const s = parsePersisted(junk);
      assert.deepEqual(s.drafts, {});
      assert.deepEqual(s.onboardingSkipped, {});
    }
    const mixed = parsePersisted({ drafts: { ok: { config: a, savedAt: 't' }, bad: { config: a } }, onboardingSkipped: { u1: true, u2: 'yes' } });
    assert.deepEqual(Object.keys(mixed.drafts), ['ok']);
    assert.deepEqual(Object.keys(mixed.onboardingSkipped), ['u1']);
  });
});

describe('avatar onboarding prompt', () => {
  it('prompts only a user without an avatar who has not skipped', () => {
    assert.equal(shouldPromptOnboarding({ hasAvatar: false, skipped: false, loading: false }), true);
    assert.equal(shouldPromptOnboarding({ hasAvatar: true, skipped: false, loading: false }), false);
    assert.equal(shouldPromptOnboarding({ hasAvatar: false, skipped: true, loading: false }), false);
  });

  it('never prompts while loading or when the check failed (unknown)', () => {
    assert.equal(shouldPromptOnboarding({ hasAvatar: false, skipped: false, loading: true }), false);
    assert.equal(shouldPromptOnboarding({ hasAvatar: null, skipped: false, loading: false }), false);
  });

  it('remembers a skip per user', () => {
    const s = markOnboardingSkipped(EMPTY_DRAFT_STATE, 'u1');
    assert.equal(s.onboardingSkipped.u1, true);
    assert.equal(s.onboardingSkipped.u2, undefined);
  });
});
