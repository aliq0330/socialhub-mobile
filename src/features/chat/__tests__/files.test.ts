import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { en } from '../../../core/i18n/locales/en/index.ts';
import { tr } from '../../../core/i18n/locales/tr/index.ts';
import { clock, fileSize, fileView, isVoice, nextRate, openable, RATES, safeFileName } from '../domain/files.ts';
import { RoomLink } from '../domain/roomLink.ts';
import { ALLOWED_MIME, kindOfPicked, SIZE_LIMITS, validateFile } from '../domain/validation.ts';
import type { Attachment, ChatMessage } from '../types/index.ts';

const file = (over: Partial<Attachment>): Attachment => ({ id: 'a', bucket: 'chat-files', path: 'c/u/a.pdf', name: 'a.pdf', mime: 'application/pdf', size: 1, durationMs: null, width: null, height: null, ...over });
const message = (over: Partial<ChatMessage>) => ({ id: 'm', conversationId: 'c', seq: 4, deletedAt: null, attachments: [], reactions: [], ...over }) as unknown as ChatMessage;

describe('files of a chat', () => {
  it('the kinds are the ones the newest migration lets through, and the buckets take the same', () => {
    const sql = readFileSync(new URL('../../../../supabase/migrations/20270213000000_chat_file_kinds.sql', import.meta.url), 'utf8');
    const quoted = (part: string | undefined) => [...(part ?? '').matchAll(/'([a-z]+\/[^']+)'/g)].map((m) => m[1]);
    for (const kind of ['image', 'video', 'audio', 'file'] as const) assert.deepEqual(quoted(new RegExp(`when '${kind}'\\s+then mime in \\(([^)]*)\\)`).exec(sql)?.[1]), [...ALLOWED_MIME[kind]], kind);
    for (const [bucket, kind] of [['chat-audio', 'audio'], ['chat-files', 'file']] as const) assert.deepEqual(quoted(new RegExp(`array\\[([^\\]]*)\\] where id = '${bucket}'`).exec(sql)?.[1]), [...ALLOWED_MIME[kind]], bucket);
  });
  it('the sentence about sizes tells the real limits in both languages', () => {
    const mb = (n: number) => `${n / 1024 / 1024} MB`;
    for (const text of [tr.messages.errors.fileTooLarge, en.messages.errors.fileTooLarge]) for (const kind of ['image', 'video', 'audio', 'file'] as const) assert.ok(text.includes(mb(SIZE_LIMITS[kind])), `${kind}: ${text}`);
  });
  it('every kind that may be sent has a way to be shown', () => {
    assert.deepEqual(ALLOWED_MIME.image.map(fileView), ['photo', 'photo', 'photo']);
    assert.ok(ALLOWED_MIME.video.every((m) => fileView(m) === 'video') && ALLOWED_MIME.audio.every((m) => fileView(m) === 'audio'));
    assert.deepEqual(ALLOWED_MIME.file.filter((m) => fileView(m) === 'text'), ['text/plain', 'text/csv']);
    assert.deepEqual(ALLOWED_MIME.file.filter((m) => fileView(m) === 'other'), ['application/zip']);
    assert.equal(fileView('text/html'), 'other');
  });
  it('a picked file is known by what the phone calls it, else by its name', () => {
    assert.equal(kindOfPicked('audio/vnd.wave', 'x.wav'), 'audio/wav');
    assert.equal(kindOfPicked('text/csv; charset=utf-8', 'x.csv'), 'text/csv');
    assert.equal(kindOfPicked('application/octet-stream', 'Sunum.PPTX'), 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
    assert.equal(kindOfPicked(null, 'not.rtf'), 'application/rtf');
    assert.equal(validateFile('file', { mime: kindOfPicked('text/html', 'page.html'), size: 5 }), 'unsupported_type');
    assert.equal(kindOfPicked(undefined, 'noending'), 'application/octet-stream');
  });
  it('a tap opens photos, videos and documents that were sent; a voice message plays in its place', () => {
    assert.equal(openable(message({ attachments: [file({})] }))?.id, 'a');
    assert.equal(openable(message({ attachments: [file({ mime: 'audio/mp4' })] })), undefined);
    assert.equal(openable(message({ seq: null, attachments: [file({})] })), undefined);
    assert.equal(openable(message({ attachments: [file({ bucket: '' })] })), undefined);
    assert.equal(openable(message({ deletedAt: 'x', attachments: [file({})] })), undefined);
  });
  it('tells a recording from a picked sound', () => {
    assert.equal(isVoice(file({ mime: 'audio/mp4', name: 'voice-1766.m4a' })), true);
    assert.equal(isVoice(file({ mime: 'audio/mp4', name: 'x.m4a', durationMs: 900 })), true);
    assert.equal(isVoice(file({ mime: 'audio/mpeg', name: 'sarki.mp3' })), false);
    assert.equal(isVoice(file({ name: 'voice-1.pdf' })), false);
  });
  it('writes sizes, times and speeds', () => {
    assert.deepEqual([fileSize(10), fileSize(300 * 1024), fileSize(1.5 * 1024 * 1024)], [{ value: 1, unit: 'KB' }, { value: 300, unit: 'KB' }, { value: 1.5, unit: 'MB' }]);
    assert.deepEqual([clock(7.9), clock(750), clock(3723), clock(NaN), clock(-1)], ['0:07', '12:30', '1:02:03', '0:00', '0:00']);
    assert.deepEqual(RATES.map(nextRate), [1.5, 2, 1]);
  });
  it('a name can be a file name on the phone', () => {
    assert.equal(safeFileName('../../Ödev/şubat:1.pdf'), '_.._Ödev_şubat_1.pdf');
    assert.equal(safeFileName('...'), 'file');
    const long = safeFileName(`${'a'.repeat(300)}.docx`);
    assert.ok(long.length === 100 && long.endsWith('.docx'));
  });
});

describe('the room under the file screen', () => {
  it('hears what was changed there, until it is left', () => {
    const link = new RoomLink();
    const heard: string[] = [];
    const leave = link.join('c', { change: (id) => heard.push(id) });
    link.change('c', 'm1', (m) => m);
    link.change('other', 'm2', (m) => m);
    leave();
    link.change('c', 'm3', (m) => m);
    assert.deepEqual(heard, ['m1']);
  });
  it('an answer reaches the open room at once and a room opened later, but only once', () => {
    const link = new RoomLink();
    let told = 0;
    link.answer(message({ id: 'early' }));
    assert.equal(link.takeAnswer('c')?.id, 'early');
    assert.equal(link.takeAnswer('c'), null);
    const stop = link.onAnswer('c', () => { told += 1; });
    link.answer(message({ id: 'now' }));
    stop();
    link.answer(message({ id: 'later' }));
    assert.equal(told, 1);
    assert.equal(link.takeAnswer('c')?.id, 'later');
  });
});
