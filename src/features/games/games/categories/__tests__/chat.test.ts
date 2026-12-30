import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeMatch } from '../../../referee/__tests__/support.ts';
import { categoriesInChat, type Written } from '../engine/chat.ts';
import type { View } from '../engine/engine.ts';
import { fold, knows } from '../engine/knowledge.ts';

const start = (settings = {}, seed = 4) => makeMatch(categoriesInChat, ['a'], { lang: 'tr', sheet: 'classic', rounds: 1, seconds: 90, ...settings }, seed);
const sheet = (m: ReturnType<typeof start>) => (m.last.state.engine as { sheet: Written[] | null }).sheet;

describe('isim şehir in a chat', () => {
  it('a sheet is handed in with gaps too, and the lists say what is a word', () => {
    const m = start();
    const v = m.view<View>('a');
    assert.ok(v.alone && v.phase === 'write' && v.columns.length === 5 && v.letter.length === 1);
    assert.equal(m.act('a', { type: 'sheet', words: ['x'] }), 'invalid_action');
    assert.equal(m.act('a', { type: 'stop', words: [`${v.letter}zzq`, '', '<b>', 'Ğğğ', v.letter] }), null);
    assert.equal(m.last.done, true);
    assert.deepEqual(sheet(m)!.map((w) => [w.fits, w.known]), [[true, false], [false, false], [false, false], [false, false], [false, false]]);
    assert.equal(m.last.state.scores.a, 0, 'the points come when all have played');
  });

  it('when the time is up the last letters may still arrive, then it is over', () => {
    const m = start();
    m.act('a', { type: 'sheet', words: ['', 'a', '', '', ''] });
    m.wait(90_001);
    m.tick();
    assert.equal(m.last.phase, 'grace');
    assert.equal(m.act('a', { type: 'sheet', words: ['', 'ab', '', '', ''] }), null);
    m.wait(5000);
    m.tick();
    assert.ok(m.last.done);
    assert.equal(sheet(m)![1]!.word, 'ab');
  });

  it('knows names, cities, animals, plants and things of both languages', () => {
    const yes: [Parameters<typeof knows>[0], Parameters<typeof knows>[1], string][] = [
      ['tr', 'name', 'Zeynep'], ['tr', 'name', 'İLKER'], ['tr', 'city', 'Iğdır'], ['tr', 'city', 'ızmır'.replace(/ı/g, 'i')], ['tr', 'city', 'Diyarbakır'], ['tr', 'city', 'Berlin'], ['tr', 'city', 'Kadıköy'], ['tr', 'animal', 'Kartal'], ['tr', 'animal', 'uğur  böceği'],
      ['tr', 'plant', 'Papatya'], ['tr', 'plant', 'salkım söğüt'], ['tr', 'thing', 'Kalem'], ['tr', 'thing', 'çaydanlık'], ['tr', 'thing', 'ayakkabı bağı'],
      ['en', 'name', 'Oliver'], ['en', 'city', 'London'], ['en', 'city', 'Los Angeles'], ['en', 'animal', 'Guinea pig'], ['en', 'plant', 'Sunflower'], ['en', 'thing', 'hammer'],
    ];
    for (const [lang, column, word] of yes) assert.ok(knows(lang, column, word), `${lang} ${column} ${word}`);
    const no: typeof yes = [['tr', 'city', 'Kalem'], ['tr', 'animal', 'Ankara'], ['tr', 'thing', 'zzqx'], ['tr', 'plant', ''], ['en', 'name', 'xqz'], ['en', 'thing', 'constructor!']];
    for (const [lang, column, word] of no) assert.ok(!knows(lang, column, word), `${lang} ${column} ${word}`);
  });

  it('accents that are not the language’s own do not count', () => {
    assert.equal(fold('  São   Paulo ', 'tr'), 'sao paulo');
    assert.equal(fold('IĞDIR', 'tr'), 'ığdır');
    assert.equal(fold('Çeşme', 'tr'), 'çeşme');
    assert.equal(fold('Málaga', 'en'), 'malaga');
  });
});
