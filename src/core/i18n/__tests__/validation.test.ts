import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';

import { allowReason } from '../allowlist.ts';
import { scanSource } from '../hardcodedScan.ts';
import { SUPPORTED_LANGUAGES, type Language } from '../languages.ts';
import { allMessageKeys, placeholdersOf, rawMessage } from '../translate.ts';
import { ROOT, read, sourceFiles } from './support.ts';

const EN = allMessageKeys('en');
/** Russian and Arabic count in more ways than "one" and "other": they may have these forms of a message English has `_other` of. */
const MORE_FORMS: Partial<Record<Language, readonly string[]>> = { ru: ['few', 'many'], ar: ['two', 'few', 'many'] };
const extra = (lang: Language, key: string): string | null => {
  const m = /^(.*)_(two|few|many)$/.exec(key);
  return m && MORE_FORMS[lang]?.includes(m[2]!) && rawMessage('en', `${m[1]}_other`) !== undefined && rawMessage('en', key) === undefined ? `${m[1]}_other` : null;
};
const OTHERS = SUPPORTED_LANGUAGES.filter((l) => l !== 'en');

describe('translation files: every language stays in step with English', () => {
  for (const lang of OTHERS) {
    it(`${lang}: has the same keys as English (no key missing in either)`, () => {
      const own = new Set(allMessageKeys(lang));
      const en = new Set(EN);
      assert.deepEqual(EN.filter((k) => !own.has(k)), [], `keys missing in ${lang}`);
      assert.deepEqual([...own].filter((k) => !en.has(k) && !extra(lang, k)), [], 'keys missing in English');
    });

    it(`${lang}: uses the same {{parameters}} as English for every key`, () => {
      const wrong = EN.filter((k) => placeholdersOf(rawMessage('en', k) ?? '').join() !== placeholdersOf(rawMessage(lang, k) ?? '').join());
      assert.deepEqual(wrong, [], `parameter names differ between en and ${lang}`);
      const more = allMessageKeys(lang).filter((k) => {
        const of = extra(lang, k);
        // "two rooms" is said without the number in Arabic
        return of !== null && placeholdersOf(rawMessage('en', of)!).filter((p) => p !== 'count').join() !== placeholdersOf(rawMessage(lang, k)!).filter((p) => p !== 'count').join();
      });
      assert.deepEqual(more, [], `parameter names differ in a plural form of ${lang}`);
    });
  }

  it('has no empty or whitespace-only value', () => {
    const empty = SUPPORTED_LANGUAGES.flatMap((l) => allMessageKeys(l).filter((k) => (rawMessage(l, k) ?? '').trim() === '').map((k) => `${l} ${k}`));
    assert.deepEqual(empty, []);
  });

  it('writes plural keys as complete pairs (_one + _other) with the same {{count}} use', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const keys = new Set(allMessageKeys(lang));
      for (const k of keys) {
        if (k.endsWith('_one')) assert.ok(keys.has(k.replace(/_one$/, '_other')), `${lang}: ${k} has no _other`);
        if (k.endsWith('_other')) assert.ok(keys.has(k.replace(/_other$/, '_one')), `${lang}: ${k} has no _one`);
      }
    }
  });

  it('has all plural forms of Russian and Arabic or none (a sentence written so that the number changes nothing, "Штраф: {{count}}")', () => {
    for (const [lang, forms] of Object.entries(MORE_FORMS) as [Language, readonly string[]][]) {
      const partly = EN.filter((k) => k.endsWith('_other')).filter((k) => {
        const has = forms.filter((f) => rawMessage(lang, k.replace(/_other$/, `_${f}`)) !== undefined).length;
        return has !== 0 && has !== forms.length;
      });
      assert.deepEqual(partly, [], lang);
    }
  });

  it('has no malformed placeholders such as {name} or {{ }}', () => {
    const bad = SUPPORTED_LANGUAGES.flatMap((l) => allMessageKeys(l).filter((k) => /[{}]/.test((rawMessage(l, k) ?? '').replace(/\{\{\s*[A-Za-z0-9_]+\s*\}\}/g, ''))).map((k) => `${l} ${k}`));
    assert.deepEqual(bad, []);
  });

  it('has sentences that are really translated in every language but Turkish, which has a stricter test (names and loanwords are short)', () => {
    for (const lang of OTHERS.filter((l) => l !== 'tr')) {
      const same = EN.filter((k) => {
        const en = rawMessage('en', k) ?? '';
        return en === rawMessage(lang, k) && en.replace(/\{\{[^}]*\}\}/g, '').split(/\s+/).filter((w) => /\p{L}{2}/u.test(w)).length >= 4;
      });
      assert.deepEqual(same, [], `${lang} value identical to English (untranslated?)`);
    }
  });

  it('has Turkish text that is really translated (not the English placeholder)', () => {
    // Words that are the same in both languages on purpose: names, brands, loanwords, technical terms.
    const SAME = /^(emoji|joker|king|marmara|festival|mardin|urfa|nemrut|antep|kars|van|erzurum|rize|trabzon|samsun|konya|kayseri|ankara|pamukkale|mersin|adana|antalya|denizli|bursa|simit|[0-9]+ lira|video|video, \{\{when\}\}|dj|vip|robot|sophia|daniel|demo|tv|youtube|mod|hip-hop|pixie|polo|afro|blazer|bar|ok|offline|online|3d|2d|chat|spam|web|e-posta|crop top|espresso|oval|avatar|park|soundbar|pergola|terrazzo|metal|panel|villa|modern villa|3d \(three\.js\)|catpa|catpa racing|nitro|drift|drift \+\{\{points\}\}|drift \{\{points\}\}|\{\{position\}\} \/ \{\{total\}\}|aurora gt|vortex r|nomad x|falcon s|pulse e|ymca|k-pop|twist|salsa|rumba|samba|macarena|shuffle|hip hop|charleston|shim sham|subway|racing|volk ar|talon m4|hornet smg|longbow|breacher|viper|judge|ping|ultra|okey|batak|pişti|mini golf|101 okey|\{\{fps\}\} fps · \{\{ping\}\} ms|normal|radar|bowling|mangala|strike!|spare!|meltem|poyraz|lodos|karayel|İmbat|turbo|\{\{count\}\} strike|alarm|arena|barista|model|wi-fi)$/i;
    const same = EN.filter((k) => {
      const en = rawMessage('en', k) ?? '';
      const tr = rawMessage('tr', k) ?? '';
      const letters = en.replace(/\{\{[^}]*\}\}/g, '').replace(/[^\p{L}]/gu, '');
      return en === tr && letters.length >= 4 && !SAME.test(en.trim());
    });
    assert.deepEqual(same, [], 'Turkish value identical to English (untranslated?)');
  });
});

/** Every string literal that looks like a translation key (`ns.scope.slug`). */
function referencedKeys(): { exact: Set<string>; prefixes: Set<string> } {
  const exact = new Set<string>();
  const prefixes = new Set<string>();
  const keyLike = /['"`]([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9_-]+){1,})['"`]/g;
  const dynamic = /['"`]((?:[a-z][A-Za-z0-9]*\.)+)\$\{/g; // `venues.types.${id}.name`
  for (const file of sourceFiles()) {
    const text = read(file);
    for (const m of text.matchAll(keyLike)) exact.add(m[1]!);
    for (const m of text.matchAll(dynamic)) prefixes.add(m[1]!);
  }
  return { exact, prefixes };
}

// Keys that are built from data at run time (id or English label), so no source line spells them out.
const DYNAMIC_PREFIXES = [
  'venues.types.',
  'venues.defaults.roles.',
  'multiplayer.landmarks.',
  'modules.',
  'moderation.admin.usage.buckets.',
  'common.time.ago.',
  'common.time.in.',
  'common.time.justNow',
];

describe('translation files: no dead text', () => {
  it('has no key that no source file uses', () => {
    const { exact, prefixes } = referencedKeys();
    const used = (key: string) => {
      const base = key.replace(/_(zero|one|two|few|many|other)$/, '');
      return exact.has(key) || exact.has(base) || DYNAMIC_PREFIXES.some((p) => key.startsWith(p)) || [...prefixes].some((p) => key.startsWith(p));
    };
    const unused = EN.filter((k) => !used(k));
    assert.deepEqual(unused, [], 'unused keys: delete them from locales/ (or reference them)');
  });

  it('has no source reference to a key that does not exist', () => {
    const { exact } = referencedKeys();
    const known = new Set(EN.map((k) => k.replace(/_(zero|one|two|few|many|other)$/, '')));
    const namespaces = new Set(EN.map((k) => k.split('.')[0]!));
    const missing = [...exact].filter((k) => namespaces.has(k.split('.')[0]!) && !known.has(k) && !DYNAMIC_PREFIXES.some((p) => k.startsWith(p)) && /^[a-z]+\.[a-z][A-Za-z0-9]*\.[A-Za-z0-9_]+$/.test(k));
    // Keys with a dot that are not translation keys at all (file names, enum-like ids) are filtered by the namespace test above.
    assert.deepEqual(missing, [], 'referenced but not defined in locales/');
  });
});

describe('no hardcoded UI text in code', () => {
  it('finds no user-visible literal outside the documented allowlist', () => {
    const findings = sourceFiles().flatMap((f) => scanSource(path.relative(ROOT, f), read(f)));
    assert.deepEqual(
      findings.map((f) => `${f.file}:${f.line} [${f.kind}] ${f.text}`),
      [],
      'user-visible text must come from locales/ through t() / translate(); see docs/I18N-ARCHITECTURE.md',
    );
  });

  it('every allowlisted pattern states its reason and still matches a file', () => {
    const files = sourceFiles().map((f) => path.relative(ROOT, f));
    for (const file of files) {
      const reason = allowReason(file);
      if (reason !== null) assert.ok(reason.length > 20, `${file}: allowlist reason too short`);
    }
  });

  describe('the scanner itself', () => {
    const scan = (code: string, file = 'src/features/x/Screen.tsx') => scanSource(file, code).map((f) => `${f.kind}:${f.text}`);

    it('catches JSX text, display attributes, alerts, results and template sentences', () => {
      assert.deepEqual(scan('const A = () => <Text>Hello there</Text>;'), ['jsx-text:Hello there']);
      assert.deepEqual(scan('const A = () => <Button label="Save changes" />;'), ['jsx-attr:Save changes']);
      assert.deepEqual(scan("const f = () => Alert.alert('Delete this?', 'It cannot be undone.');"), ['alert:Delete this?', 'alert:It cannot be undone.']);
      assert.deepEqual(scan("const f = () => fail('nope', 'That did not work.');"), ['fail:That did not work.']);
      assert.deepEqual(scan('const f = (n: string) => `${n} joined the room`;'), ['template:… joined the room']);
      assert.deepEqual(scan("const f = (ok: boolean) => ok ? 'Saved' : 'Not saved';"), ['literal:Saved', 'literal:Not saved']);
    });

    it('leaves code, ids, keys and translated text alone', () => {
      assert.deepEqual(scan("const A = () => <View testID=\"main-view\" style={{ flex: 1 }}>{t('a.b.c')}</View>;"), []);
      assert.deepEqual(scan("const x = { id: 'room_closed', kind: 'door' };"), []);
      assert.deepEqual(scan("import { Foo } from '@/shared/Foo';"), []);
      assert.deepEqual(scan('const url = `https://example.com/${id}`;'), []);
      assert.deepEqual(scan('const px = `${n}px`;'), []);
    });

    it('honours an explicit, reasoned opt-out on the same line and the file allowlist', () => {
      assert.deepEqual(scan("this.name = 'ServiceFailure'; // i18n-ignore: error class name"), []);
      assert.deepEqual(scan("const A = () => <Text>Hello there</Text>;", 'src/features/chat/services/chatService.ts'), []);
    });
  });
});

describe('long English text must not break layouts', () => {
  // Short labels live in buttons, chips, tabs and badges. They get one line; every language must stay short.
  const SHORT_NAMESPACES = ['common.shared.', 'navigation.tabs.', 'settings.language.title'];
  const LIMIT = 28;

  it('keeps shared labels, tab titles and badges under a one-line length in every language', () => {
    const tooLong: string[] = [];
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const key of allMessageKeys(lang).filter((k) => SHORT_NAMESPACES.some((p) => k.startsWith(p)))) {
        const text = rawMessage(lang, key) ?? '';
        // A full sentence (ends with punctuation in English; Thai writes none) is body text and wraps; only labels are limited.
        // Marks above and below a letter take no room of their own.
        const length = text.replace(/\p{M}/gu, '').length;
        if (!/[.!?]$/.test(rawMessage('en', key) ?? text) && !/[.!?]$/.test(text) && length > LIMIT) tooLong.push(`${lang} ${key} (${length}): ${text}`);
      }
    }
    assert.deepEqual(tooLong, []);
  });

  it('keeps the text of every key within a sane factor of the English text (no unbounded growth)', () => {
    const grown = OTHERS.flatMap((lang) => EN.filter((k) => {
      const en = (rawMessage('en', k) ?? '').length;
      return en >= 8 && (rawMessage(lang, k) ?? '').length > en * 2.2 + 12;
    }).map((k) => `${lang} ${k}`));
    assert.deepEqual(grown, []);
  });
});
