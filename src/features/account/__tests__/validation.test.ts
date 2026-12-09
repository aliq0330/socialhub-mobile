import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  extensionForMime,
  normalizeUsername,
  validateBio,
  validateDisplayName,
  validateEmail,
  validateImage,
  validatePassword,
  validateUsername,
} from '../validation.ts';

describe('username rules', () => {
  it('normalises case, whitespace and a leading @', () => {
    assert.equal(normalizeUsername('  @Alex_R  '), 'alex_r');
  });
  it('accepts valid names regardless of case', () => {
    assert.equal(validateUsername('Alex_99'), null);
    assert.equal(validateUsername('abc'), null);
    assert.equal(validateUsername('a'.repeat(20)), null);
  });
  it('rejects empty, too short, too long and bad characters', () => {
    assert.ok(validateUsername(''));
    assert.ok(validateUsername('ab'));
    assert.ok(validateUsername('a'.repeat(21)));
    assert.ok(validateUsername('has space'));
    assert.ok(validateUsername('emoji😀'));
    assert.ok(validateUsername('dot.name'));
  });
  it('rejects reserved names in any case', () => {
    assert.ok(validateUsername('admin'));
    assert.ok(validateUsername('SocialHub'));
  });
});

describe('email, password and text rules', () => {
  it('validates email shape', () => {
    assert.equal(validateEmail('a@b.co'), null);
    assert.ok(validateEmail(''));
    assert.ok(validateEmail('no-at-sign'));
    assert.ok(validateEmail('a@b'));
    assert.ok(validateEmail('a b@c.com'));
  });
  it('requires 8+ chars with a letter and a number', () => {
    assert.equal(validatePassword('abcdef12'), null);
    assert.ok(validatePassword('short1'));
    assert.ok(validatePassword('allletters'));
    assert.ok(validatePassword('12345678'));
    assert.ok(validatePassword('a1'.repeat(40)));
  });
  it('limits display name and bio', () => {
    assert.equal(validateDisplayName('Alex'), null);
    assert.ok(validateDisplayName('   '));
    assert.ok(validateDisplayName('x'.repeat(61)));
    assert.equal(validateBio('x'.repeat(280)), null);
    assert.ok(validateBio('x'.repeat(281)));
  });
});

describe('image rules', () => {
  it('accepts JPEG, PNG and WebP within the size limit', () => {
    assert.equal(validateImage({ mimeType: 'image/jpeg', sizeBytes: 1000 }, 'avatar'), null);
    assert.equal(validateImage({ mimeType: 'IMAGE/PNG', sizeBytes: 1000 }, 'cover'), null);
    assert.equal(validateImage({ mimeType: 'image/webp', sizeBytes: null }, 'avatar'), null);
  });
  it('rejects other types, including HEIC and GIF, and missing types', () => {
    assert.ok(validateImage({ mimeType: 'image/heic', sizeBytes: 1 }, 'avatar'));
    assert.ok(validateImage({ mimeType: 'image/gif', sizeBytes: 1 }, 'avatar'));
    assert.ok(validateImage({ mimeType: null, sizeBytes: 1 }, 'avatar'));
  });
  it('enforces 5 MB for avatars and 8 MB for covers', () => {
    assert.ok(validateImage({ mimeType: 'image/png', sizeBytes: 5 * 1024 * 1024 + 1 }, 'avatar'));
    assert.equal(validateImage({ mimeType: 'image/png', sizeBytes: 5 * 1024 * 1024 + 1 }, 'cover'), null);
    assert.ok(validateImage({ mimeType: 'image/png', sizeBytes: 8 * 1024 * 1024 + 1 }, 'cover'));
  });
  it('maps mime types to file extensions', () => {
    assert.equal(extensionForMime('image/png'), 'png');
    assert.equal(extensionForMime('image/webp'), 'webp');
    assert.equal(extensionForMime('image/jpeg'), 'jpg');
  });
});
