import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { BOUTIQUE, WEDDING_WEAR, costsCoins, withoutTried } from '../engine/boutique.ts';
import { CLOTHES, putOn } from '../engine/clothes.ts';
import { createDefaultCreatorConfig } from '../engine/config.ts';
import { COSTUMES } from '../engine/costumes.ts';
import { STARTER_RACKS, starterOutfit } from '../engine/starterLook.ts';

const SQL = readFileSync(new URL('../../../../../supabase/migrations/20270217000000_weddings.sql', import.meta.url), 'utf8');

describe('the boutique', () => {
  it('has the prices and the wedding clothes of the server', () => {
    const prices = Object.fromEntries([...SQL.matchAll(/\('wear_(\w+)', (\d+), 'boutique'\)/g)].map((m) => [m[1]!, Number(m[2])]));
    assert.deepEqual(prices, BOUTIQUE);
    const items = [...SQL.matchAll(/^ {2}\('((?:fe)?male_\w+)', (true|false)\)/gm)];
    assert.deepEqual(items.map((m) => m[1]!).sort(), Object.keys(BOUTIQUE).sort());
    assert.deepEqual(items.filter((m) => m[2] === 'true').map((m) => m[1]!).sort(), [...WEDDING_WEAR].sort());
  });

  it('sells registered garments for both bodies, and nothing somebody starts with or a costume needs', () => {
    for (const id of Object.keys(BOUTIQUE)) assert.ok(CLOTHES.some((c) => c.id === id), id);
    for (const sex of ['male', 'female'] as const) assert.ok(WEDDING_WEAR.filter((id) => id.startsWith(`${sex}_top_`)).length >= 3, sex);
    const free = JSON.stringify([STARTER_RACKS, COSTUMES]);
    for (const id of Object.keys(BOUTIQUE)) assert.ok(!free.includes(`"${id}"`), id);
  });

  it('takes off what was only tried on, and nobody stands there half dressed', () => {
    const own = starterOutfit('female', 'someone');
    const plain = { ...createDefaultCreatorConfig('female'), ...own };
    const gown = putOn(plain, 'top', 'female_top_bridal_gown');
    assert.equal(gown.bottom, undefined);
    const back = withoutTried(gown, ['female_top_bridal_gown'], own);
    assert.deepEqual([back.top, back.bottom, back.shoes, back.hair], [own.top, own.bottom, own.shoes, own.hair]);
    const shoes = withoutTried(putOn(plain, 'shoes', 'female_shoes_bridal_flats'), ['female_shoes_bridal_flats'], own);
    assert.deepEqual([shoes.top, shoes.shoes], [own.top, own.shoes]);
    assert.ok(costsCoins('male_top_groom_suit') && !costsCoins(own.top));
  });
});
