import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { interpolate, placeholdersOf, setActiveLanguage, translate, translateDynamic, translateIn, translateOr } from '../translate.ts';

afterEach(() => setActiveLanguage('en'));

describe('translate()', () => {
  it('switches language at run time and returns the right wording', () => {
    setActiveLanguage('en');
    assert.equal(translate('common.shared.cancel'), 'Cancel');
    setActiveLanguage('tr');
    assert.equal(translate('common.shared.cancel'), 'Vazgeç');
  });

  it('substitutes parameters', () => {
    setActiveLanguage('en');
    assert.equal(translate('profile.validation.useLeastCharacters', { min: 8 }), 'Use at least 8 characters.');
    setActiveLanguage('tr');
    assert.equal(translate('profile.validation.useLeastCharacters', { min: 8 }), 'En az 8 karakter kullanın.');
  });

  it('keeps an unknown placeholder visible instead of printing "undefined"', () => {
    assert.equal(interpolate('Hello {{name}}', {}), 'Hello {{name}}');
    assert.equal(interpolate('Hello {{ name }}', { name: 'Ada' }), 'Hello Ada');
    assert.deepEqual(placeholdersOf('{{b}} and {{a}} and {{b}}'), ['a', 'b', 'b']);
  });

  it('chooses plural forms with the language rules', () => {
    setActiveLanguage('en');
    assert.equal(translate('friends.findFriendsScreen.mutual', { count: 1 }), '1 mutual friend');
    assert.equal(translate('friends.findFriendsScreen.mutual', { count: 3 }), '3 mutual friends');
    assert.equal(translate('friends.findFriendsScreen.mutual', { count: 0 }), '0 mutual friends');
    setActiveLanguage('tr');
    assert.equal(translate('friends.findFriendsScreen.mutual', { count: 1 }), '1 ortak arkadaş');
    assert.equal(translate('friends.findFriendsScreen.mutual', { count: 3 }), '3 ortak arkadaş');
  });

  it('translateIn() ignores the active language', () => {
    setActiveLanguage('en');
    assert.equal(translateIn('tr', 'common.shared.cancel'), 'Vazgeç');
    assert.equal(translateIn('en', 'common.shared.cancel'), 'Cancel');
  });

  it('a key missing everywhere is returned as the key (visible), a plug-in text falls back to its own wording', () => {
    assert.equal(translateDynamic('no.such.key'), 'no.such.key');
    assert.equal(translateOr('no.such.key', 'Fallback {{x}}', { x: 1 }), 'Fallback 1');
    setActiveLanguage('tr');
    assert.equal(translateOr('modules.friends.name', 'Friends'), 'Arkadaşlar');
  });

  it('writes Turkish characters correctly (ç ğ ı İ ö ş ü)', () => {
    setActiveLanguage('tr');
    const text = [translate('settings.language.title'), translate('common.shared.friends'), translate('auth.welcomeScreen.welcomeSocialHub'), translate('common.shared.couldLoadAvatar')].join(' ');
    assert.match(text, /[çğıöşüÇĞİÖŞÜ]/);
    assert.doesNotMatch(text, /�|Ã|Å/); // no mojibake
  });
});
