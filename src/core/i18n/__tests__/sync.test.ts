import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { reconcileLanguage } from '../sync.ts';

const T1 = '2026-12-01T10:00:00.000Z';
const T2 = '2026-12-02T10:00:00.000Z';

describe('language sync after sign-in (device <-> Supabase user_settings)', () => {
  it('neither side chose: nothing is written, the device default is never uploaded', () => {
    assert.deepEqual(reconcileLanguage({ chosen: null, chosenAt: null }, { language: 'en', chosenAt: null }), { kind: 'none' });
  });

  it('the account has a choice, the device has none: the device adopts it (same language on every device)', () => {
    assert.deepEqual(reconcileLanguage({ chosen: null, chosenAt: null }, { language: 'en', chosenAt: T1 }), { kind: 'adopt', language: 'en', chosenAt: T1 });
    assert.deepEqual(reconcileLanguage({ chosen: null, chosenAt: null }, { language: 'tr', chosenAt: T1 }), { kind: 'adopt', language: 'tr', chosenAt: T1 });
  });

  it('a choice made before signing in is uploaded when the account has none', () => {
    assert.deepEqual(reconcileLanguage({ chosen: 'en', chosenAt: T1 }, { language: 'en', chosenAt: null }), { kind: 'upload', language: 'en', chosenAt: T1 });
  });

  it('both chose the same language: nothing to do', () => {
    assert.deepEqual(reconcileLanguage({ chosen: 'tr', chosenAt: T1 }, { language: 'tr', chosenAt: T2 }), { kind: 'none' });
  });

  it('both chose different languages: the newer choice wins', () => {
    assert.deepEqual(reconcileLanguage({ chosen: 'en', chosenAt: T2 }, { language: 'tr', chosenAt: T1 }), { kind: 'upload', language: 'en', chosenAt: T2 });
    assert.deepEqual(reconcileLanguage({ chosen: 'en', chosenAt: T1 }, { language: 'tr', chosenAt: T2 }), { kind: 'adopt', language: 'tr', chosenAt: T2 });
  });

  it('cross-device: device A chooses English, device B (Turkish phone, no choice) signs in and gets English', () => {
    const afterA = { language: 'en', chosenAt: T2 }; // what device A uploaded
    const onB = reconcileLanguage({ chosen: null, chosenAt: null }, afterA);
    assert.equal(onB.kind, 'adopt');
    assert.equal(onB.kind === 'adopt' && onB.language, 'en');
  });

  it('an unreadable local time never overwrites the account; an unreadable account time loses to a readable local one', () => {
    assert.equal(reconcileLanguage({ chosen: 'en', chosenAt: 'garbage' }, { language: 'tr', chosenAt: T1 }).kind, 'adopt');
    assert.equal(reconcileLanguage({ chosen: 'en', chosenAt: T1 }, { language: 'tr', chosenAt: 'garbage' }).kind, 'upload');
  });

  it('an unsupported language stored on the account is ignored', () => {
    assert.equal(reconcileLanguage({ chosen: null, chosenAt: null }, { language: 'de', chosenAt: T1 }).kind, 'none');
    assert.equal(reconcileLanguage({ chosen: 'en', chosenAt: T1 }, { language: 'de', chosenAt: T2 }).kind, 'upload');
  });

  it('signing out never changes the device choice (no session reset): the function is only consulted while signed in', () => {
    // Documented rule: sync runs only for signed-in users; after sign-out the local choice stays as it was.
    assert.deepEqual(reconcileLanguage({ chosen: 'en', chosenAt: T1 }, { language: 'en', chosenAt: T1 }), { kind: 'none' });
  });
});
