import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';

import { PACKED } from '../engine/dictionary.ts';
import { known } from '../engine/lexicon.ts';
import { WORDS } from '../engine/words.ts';

const count = (lang: 'tr' | 'en'): number => Object.values(PACKED[lang]).reduce((a, s) => a + (s.match(/[A-Z]/g)?.length ?? 0), 0);

describe('the big dictionary', () => {
  it('has the everyday words and very many more, without swear words, names and made-up ones', () => {
    assert.ok(count('tr') > 50_000 && count('en') > 50_000);
    for (const lang of ['tr', 'en'] as const) for (const w of WORDS[lang]) if (w.length > 1) assert.ok(known(lang, w), `${lang} ${w}`);
    for (const w of ['kitap', 'kitaplık', 'çaydanlık', 'ışık', 'ilkbahar', 'görmek', 'zeytin', 'şemsiye', 'yağmur']) assert.ok(known('tr', w), w);
    for (const w of ['kitaplardan', 'zzz', 'taxi', 'ankara', 'a', '', 'constructor', '__proto__']) assert.ok(!known('tr', w), w);
    for (const w of ['house', 'umbrella', 'rhythm', 'zebra']) assert.ok(known('en', w), w);
    for (const w of ['london', 'qqq', 'toString']) assert.ok(!known('en', w), w);
  });

  it('is never in the app: only the server bundles and the tests load it', () => {
    const root = new URL('../../../../../../', import.meta.url);
    const files = ['app', 'src'].flatMap((d) => (readdirSync(new URL(`${d}/`, root), { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !f.includes('__tests__')).map((f) => `${d}/${f}`));
    const importers = (what: RegExp) => files.filter((f) => what.test(readFileSync(new URL(f, root), 'utf8'))).map((f) => f.split('/').slice(-3).join('/')).sort();
    assert.deepEqual(importers(/from '[^']*\/dictionary(\.ts)?'/), ['word_chain/engine/lexicon.ts']);
    assert.deepEqual(importers(/from '[^']*\/lexicon(\.ts)?'/), ['categories/engine/knowledge.ts', 'word_chain/engine/engine.ts']);
    assert.deepEqual(importers(/from '[^']*\/knowledge(\.ts)?'/), ['categories/engine/chat.ts']);
    assert.deepEqual(importers(/from '[^']*(categories\/engine\/chat|word_chain\/engine\/engine|chatEngines)(\.ts)?'/), ['features/games/games/chatEngines.ts', 'features/games/games/serverGames.ts', 'features/games/games/tables.ts', 'features/games/referee/judge.ts'].map((f) => f.split('/').slice(-3).join('/')).sort());
  });
});
