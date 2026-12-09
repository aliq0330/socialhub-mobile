import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { placeholdersOf, rawMessage, setActiveLanguage } from '../../../core/i18n/translate.ts';
import { NOTIFICATION_PARAMS, NOTIFICATION_TYPES, isNotificationType, notificationText, textOf } from '../messages.ts';

afterEach(() => setActiveLanguage('en'));

describe('notifications are stored as type + params and worded in the viewer language', () => {
  it('has a title and a body in both languages for every type, using exactly the declared params', () => {
    assert.ok(NOTIFICATION_TYPES.includes('friend_request_received'));
    for (const type of NOTIFICATION_TYPES) {
      for (const part of ['title', 'body'] as const) {
        for (const lang of ['en', 'tr'] as const) {
          const text = rawMessage(lang, `notifications.types.${type}.${part}`);
          assert.ok(text, `${lang} ${type}.${part}`);
          const allowed: readonly string[] = NOTIFICATION_PARAMS[type];
          for (const p of placeholdersOf(text)) assert.ok(allowed.includes(p), `${lang} ${type}.${part} uses undeclared {{${p}}}`);
        }
      }
      // The body names every declared param it needs; at least one param per type is used somewhere in the pair.
      const used = new Set(['title', 'body'].flatMap((part) => placeholdersOf(rawMessage('en', `notifications.types.${type}.${part}`) ?? '')));
      for (const p of NOTIFICATION_PARAMS[type]) assert.ok(used.has(p), `${type}: param ${p} is declared but never used`);
    }
  });

  it('renders the same stored notification in Turkish and English', () => {
    const payload = { type: 'friend_request_received', params: { sender_name: 'Ayşe' } } as const;
    assert.deepEqual(notificationText(payload, 'en'), { title: 'Friend request', body: 'Ayşe sent you a friend request.' });
    assert.deepEqual(notificationText(payload, 'tr'), { title: 'Arkadaşlık isteği', body: 'Ayşe size arkadaşlık isteği gönderdi.' });
  });

  it('follows the active language when none is given', () => {
    const payload = { type: 'event_starting_soon', params: { event_title: 'Konser', minutes: 15 } } as const;
    setActiveLanguage('tr');
    assert.equal(notificationText(payload).body, 'Konser 15 dakika sonra başlıyor.');
    setActiveLanguage('en');
    assert.equal(notificationText(payload).body, 'Konser starts in 15 minutes.');
  });

  it('is backward compatible: notifications stored before Phase 5 keep their finished text', () => {
    const old = { title: 'New friend request', body: 'Alex wants to connect.' };
    assert.deepEqual(textOf(old, 'tr'), old);
    assert.deepEqual(textOf({ ...old, type: 'not-a-known-type' }, 'tr'), old);
  });

  it('renders new notifications from type and params', () => {
    const n = { title: '', body: '', type: 'friend_request_accepted', params: { friend_name: 'Can' } };
    assert.equal(textOf(n, 'tr').body, 'Can arkadaşlık isteğinizi kabul etti.');
    assert.equal(textOf(n, 'en').body, 'Can accepted your friend request.');
  });

  it('recognises known types only', () => {
    assert.equal(isNotificationType('friend_request_received'), true);
    assert.equal(isNotificationType('toString'), false);
    assert.equal(isNotificationType(undefined), false);
  });
});
