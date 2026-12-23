import assert from 'node:assert/strict';
import test from 'node:test';

import { ENKAZ_PAGE, enkazAddress, isEnkazPage } from '../address.ts';

test('the game stays in its frame in both languages; every other address opens outside', () => {
  for (const l of ['tr', 'en'] as const) assert.ok(isEnkazPage(enkazAddress(l)) && enkazAddress(l).includes(`lang=${l}`) && enkazAddress(l).includes('app=1'));
  for (const u of [`${ENKAZ_PAGE}credits.txt`, 'https://github.com/mrdoob/three.js', `https://example.com/?x=${ENKAZ_PAGE}`, 'http://aliq0330.github.io/socialhub-mobile/enkaz/']) assert.equal(isEnkazPage(u), false, u);
});
