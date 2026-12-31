import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEFAULT_LANGUAGE, LANGUAGE_NAMES, SUPPORTED_LANGUAGES, isLanguage, isRightToLeft, matchLanguage, resolveInitialLanguage, restoreLanguage } from '../languages.ts';

describe('language selection (device language, manual choice, fallback)', () => {
  it('supports exactly these eleven, each named in its own language', () => {
    assert.deepEqual([...SUPPORTED_LANGUAGES], ['tr', 'en', 'es', 'pt', 'fr', 'ru', 'ar', 'hi', 'id', 'vi', 'th']);
    assert.equal(LANGUAGE_NAMES.tr, 'Türkçe');
    assert.equal(LANGUAGE_NAMES.en, 'English');
    assert.equal(LANGUAGE_NAMES.es, 'Español');
    assert.equal(LANGUAGE_NAMES.pt, 'Português');
    assert.equal(LANGUAGE_NAMES.id, 'Bahasa Indonesia');
    assert.deepEqual([LANGUAGE_NAMES.fr, LANGUAGE_NAMES.ru, LANGUAGE_NAMES.ar, LANGUAGE_NAMES.hi, LANGUAGE_NAMES.vi, LANGUAGE_NAMES.th], ['Français', 'Русский', 'العربية', 'हिन्दी', 'Tiếng Việt', 'ไทย']);
    assert.deepEqual(SUPPORTED_LANGUAGES.filter(isRightToLeft), ['ar']);
  });

  it('follows a Turkish device', () => {
    assert.equal(resolveInitialLanguage({ chosen: null, deviceLocales: ['tr-TR'] }), 'tr');
    assert.equal(resolveInitialLanguage({ chosen: null, deviceLocales: ['tr'] }), 'tr');
  });

  it('follows an English device', () => {
    for (const tag of ['en-US', 'en-GB', 'en_AU', 'EN']) assert.equal(resolveInitialLanguage({ chosen: null, deviceLocales: [tag] }), 'en', tag);
  });

  it('follows a Spanish, Portuguese or Indonesian device of any country (old Android phones call Indonesian "in")', () => {
    const of = (tag: string) => resolveInitialLanguage({ chosen: null, deviceLocales: [tag] });
    for (const tag of ['es-ES', 'es-MX', 'es-419', 'es']) assert.equal(of(tag), 'es', tag);
    for (const tag of ['pt-BR', 'pt-PT', 'pt']) assert.equal(of(tag), 'pt', tag);
    for (const tag of ['id-ID', 'id', 'in-ID', 'in_ID']) assert.equal(of(tag), 'id', tag);
  });

  it('follows a French, Russian, Arabic, Hindi, Vietnamese or Thai device of any country', () => {
    for (const [tag, want] of [['fr-CA', 'fr'], ['ru-KZ', 'ru'], ['ar-SA', 'ar'], ['ar-EG', 'ar'], ['hi-IN', 'hi'], ['vi-VN', 'vi'], ['th-TH', 'th'], ['th', 'th']] as const) assert.equal(resolveInitialLanguage({ chosen: null, deviceLocales: [tag] }), want, tag);
  });

  it('falls back to Turkish for an unsupported device language', () => {
    assert.equal(DEFAULT_LANGUAGE, 'tr');
    for (const tag of ['de-DE', 'it', 'ja-JP', 'ko-KR']) assert.equal(resolveInitialLanguage({ chosen: null, deviceLocales: [tag] }), 'tr', tag);
    assert.equal(resolveInitialLanguage({ chosen: null, deviceLocales: [] }), 'tr');
  });

  it('uses the first SUPPORTED language of the device list', () => {
    assert.equal(resolveInitialLanguage({ chosen: null, deviceLocales: ['de-DE', 'en-GB', 'tr-TR'] }), 'en');
    assert.equal(resolveInitialLanguage({ chosen: null, deviceLocales: ['it-IT', 'tr-TR'] }), 'tr');
  });

  it('a manual choice beats the device language, both ways', () => {
    assert.equal(resolveInitialLanguage({ chosen: 'en', deviceLocales: ['tr-TR'] }), 'en');
    assert.equal(resolveInitialLanguage({ chosen: 'tr', deviceLocales: ['en-US'] }), 'tr');
    assert.equal(resolveInitialLanguage({ chosen: 'en', deviceLocales: ['de-DE'] }), 'en');
  });

  it('matches language tags defensively', () => {
    assert.equal(matchLanguage('tr-TR'), 'tr');
    assert.equal(matchLanguage('en_US'), 'en');
    assert.equal(matchLanguage('de'), null);
    assert.equal(matchLanguage(''), null);
    assert.equal(matchLanguage(undefined), null);
    assert.equal(isLanguage('tr'), true);
    assert.equal(isLanguage('TR'), false);
    assert.equal(isLanguage(null), false);
  });
});

describe('persistence across an app restart', () => {
  // The store persists exactly { chosen, chosenAt } as JSON; restoreLanguage is what runs when it is read back.
  const restart = (saved: object, device: string[]) => restoreLanguage(JSON.parse(JSON.stringify(saved)), device);

  it('keeps a manual choice after a restart, even if the device language is different', () => {
    const r = restart({ chosen: 'en', chosenAt: '2026-12-09T10:00:00.000Z' }, ['tr-TR']);
    assert.equal(r.language, 'en');
    assert.deepEqual(r.choice, { chosen: 'en', chosenAt: '2026-12-09T10:00:00.000Z' });
  });

  it('keeps following the device when nothing was chosen (so a device language change is picked up)', () => {
    assert.equal(restart({ chosen: null, chosenAt: null }, ['en-US']).language, 'en');
    assert.equal(restart({ chosen: null, chosenAt: null }, ['tr-TR']).language, 'tr');
  });

  it('ignores empty, corrupt or unknown stored values', () => {
    for (const bad of [undefined, null, 'tr', 42, {}, { chosen: 'de' }, { chosen: 5 }, { chosen: 'xx', chosenAt: 'now' }]) {
      const r = restoreLanguage(bad, ['en-US']);
      assert.equal(r.choice.chosen, null, JSON.stringify(bad));
      assert.equal(r.language, 'en');
    }
  });

  it('drops a choice time that has no choice', () => {
    assert.equal(restoreLanguage({ chosen: null, chosenAt: '2026-01-01T00:00:00Z' }, []).choice.chosenAt, null);
  });
});
