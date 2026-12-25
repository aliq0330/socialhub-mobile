import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, it } from 'node:test';

import { hasMessage, rawMessage } from '../../../../core/i18n/translate.ts';
import { GAME_DEFINITIONS } from '../../games/definitions.ts';
import { settingLabel, settingValueLabel } from '../../labels.ts';

/** The kit files import sound files, which Node cannot load, so they are read as text. */
const read = (id: string) => readFileSync(new URL(`../../games/${id}/kit.ts`, import.meta.url), 'utf8');
const GAMES = GAME_DEFINITIONS.filter((d) => d.manifest.referee && !d.manifest.onlineOnly);
/** Two games are older than the kit: they bring their own settings page and sound. Everything the platform shows about them is checked all the same. */
const OWN_KIT = ['okey', 'nightfall'];
const music = new Map<string, string>();

describe('arcade games: settings, music and texts', () => {
  for (const { manifest: { id }, settings } of GAMES) {
    it(`${id}: every room setting has a text`, () => {
      for (const f of settings) {
        assert.ok(!settingLabel(f.key, id).includes('.'), f.key);
        if (f.kind === 'choice') for (const o of f.options) assert.ok(!settingValueLabel(f.key, o, id).startsWith('arcade.'), `${f.key}=${o}`);
      }
      for (const k of ['name', 'tagline', 'description', 'rule1', 'rule2', 'rule3', 'rule4']) assert.ok(hasMessage(`games.catalog.${id}.${k}`), k);
    });
    if (OWN_KIT.includes(id)) {
      it(`${id}: has no kit file`, () => assert.ok(!existsSync(new URL(`../../games/${id}/kit.ts`, import.meta.url))));
      continue;
    }
    const src = read(id);
    it(`${id}: every own setting and value has a text in both languages`, () => {
      const options = [...src.matchAll(/\{ key: '(\w+)', kind: '(toggle|choice)'(?:, options: \[([^\]]*)\])?/g)];
      assert.ok(options.length >= 5, 'a wide settings page');
      for (const [, key, , values] of options) {
        for (const k of [`arcade.${id}.options.${key}`, ...[...(values ?? '').matchAll(/'(\w+)'/g)].map((v) => `arcade.${id}.options.${key}_${v[1]}`)]) {
          for (const l of ['tr', 'en'] as const) assert.ok(rawMessage(l, k), `${l}: ${k}`);
        }
      }
    });
    it(`${id}: shows no setting that does nothing`, () => {
      const dir = new URL(`../../games/${id}/`, import.meta.url);
      const screens = (readdirSync(dir, { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx')).map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n');
      const without = /without: \[([^\]]*)\]/.exec(src)?.[1] ?? '';
      const used = { speed: /\bms\(/.test(screens), hints: screens.includes('options.hints'), confirm: screens.includes('options.confirm') };
      for (const [k, u] of Object.entries(used)) assert.equal(!without.includes(`'${k}'`), u, k);
      for (const [, key] of src.matchAll(/\{ key: '(\w+)', kind/g)) assert.ok(screens.includes(`options.${key}`), `own setting ${key}`);
    });
    it(`${id}: its own music and only sound files that exist, small enough for a phone`, () => {
      const files = [...src.matchAll(/require\('([^']+)'\)/g)].map((m) => new URL(`../../games/${id}/${m[1]}`, import.meta.url));
      for (const f of files) { assert.ok(existsSync(f), f.pathname); assert.ok(statSync(f).size < 900_000, f.pathname); }
      const own = src.match(/music: require\('[^']*\/([\w-]+\.m4a)'\)/)?.[1];
      assert.ok(own, 'music');
      assert.equal(music.get(own), undefined, 'no two games share their music');
      music.set(own, id);
    });
  }
});
