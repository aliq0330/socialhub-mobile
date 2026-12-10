import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { needsCreatorOnboarding } from '../services/onboarding.ts';

describe('required 3D avatar on first sign-in', () => {
  it('sends a signed-in account without a 3D avatar to the creator', () => {
    assert.equal(needsCreatorOnboarding({ signedIn: true, status: 'success', hasCreator: false }), true);
  });
  it('never for someone who already has one, for demo/signed-out users, or while the check is running or failed', () => {
    assert.equal(needsCreatorOnboarding({ signedIn: true, status: 'success', hasCreator: true }), false);
    assert.equal(needsCreatorOnboarding({ signedIn: false, status: 'success', hasCreator: false }), false);
    assert.equal(needsCreatorOnboarding({ signedIn: true, status: 'pending', hasCreator: false }), false);
    assert.equal(needsCreatorOnboarding({ signedIn: true, status: 'error', hasCreator: false }), false);
  });
});
