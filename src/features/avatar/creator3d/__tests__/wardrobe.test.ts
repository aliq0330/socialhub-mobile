import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';

import { readPackIndex } from '../../../../core/packs/pack.ts';
import { costsCoins } from '../engine/boutique.ts';
import { CLOTHES, coveredBy, slotOf } from '../engine/clothes.ts';
import { PLAIN_OUTFIT, standIns } from '../engine/standIn.ts';
import { CLOTH_SLOTS, type ClothId, type Sex } from '../engine/types.ts';
import { HAIR_KINDS, kindOf, kindsOn, shelf, WEAR_KINDS } from '../engine/wardrobe.ts';

const SEXES: readonly Sex[] = ['female', 'male'];
const ROOT = resolve(import.meta.dirname, '../../../../..');

describe('the shelves of the creator', () => {
  it('every garment has a kind, and one of its own slot', () => {
    const wear = WEAR_KINDS as Readonly<Record<string, readonly string[]>>;
    for (const c of CLOTHES) {
      const kind = kindOf(c);
      assert.ok(kind, `${c.id}: give it a kind in engine/wardrobe.ts`);
      const right = c.slot === 'hair' ? [...HAIR_KINDS, 'headwear'] : [...wear[c.slot]!, 'costume'];
      assert.ok(right.includes(kind), `${c.id}: ${kind}`);
    }
  });

  it('under hair there is only hair: no helmet, crown, hood or hat', () => {
    for (const sex of SEXES) {
      const hair = shelf(sex, (k, slot) => slot === 'hair' && k !== 'headwear').flatMap((f) => f.colours);
      assert.ok(hair.length >= 12, `${sex}: ${hair.length}`);
      for (const id of hair) assert.ok(!/helmet|crown|hood|hat$|princess|goddess/.test(id), id);
    }
  });

  it('every garment is on exactly one shelf, its colours on one card', () => {
    const seen = SEXES.flatMap((sex) => shelf(sex, () => true).flatMap((f) => f.colours));
    assert.equal(new Set(seen).size, seen.length);
    assert.deepEqual([...seen].sort(), CLOTHES.map((c) => c.id).sort());
    // the card shows what costs nothing, where there is such a colour: a bought suit must not hide the free blazer behind it
    for (const sex of SEXES) for (const f of shelf(sex, () => true)) assert.equal(f.colours[0], costsCoins(f.id) ? (f.colours.find((id) => !costsCoins(id)) ?? f.id) : f.id);
  });

  it('what is not for sale stays away, and so does a card without colours', () => {
    const all = shelf('male', (k) => k === 'tee');
    const some = shelf('male', (k) => k === 'tee', (id) => id !== all[0]!.id);
    assert.ok(!some.flatMap((f) => f.colours).includes(all[0]!.id));
    assert.equal(shelf('male', () => true, () => false).length, 0);
    assert.deepEqual(kindsOn(all, WEAR_KINDS.top), ['tee']);
  });
});

describe('while a garment has not arrived', () => {
  it('its slot gets the plain piece, the rest stays', () => {
    const worn: ClothId[] = ['male_top_varsity_jacket', 'male_bottom_khaki_cargo', 'male_hair_afro'];
    assert.deepEqual(standIns(worn, new Set()), worn);
    const seen = standIns(worn, new Set<ClothId>(['male_top_varsity_jacket']));
    assert.deepEqual([...seen].sort(), ['male_bottom_khaki_cargo', 'male_hair_afro', PLAIN_OUTFIT.male.top].sort());
    assert.ok(!seen.some((id) => slotOf(id) === 'shoes')); // barefoot by choice
  });

  it('nobody is undressed by a missing dress, and nothing is worn twice', () => {
    for (const c of CLOTHES) {
      const seen = standIns([c.id], new Set([c.id]));
      const slots = seen.map((id) => slotOf(id)!);
      assert.equal(new Set(slots).size, slots.length, c.id);
      for (const slot of [c.slot, ...coveredBy(c.id)]) assert.ok(slots.includes(slot), `${c.id}: ${slot}`);
      for (const id of seen) assert.ok(id.startsWith(`${c.sex}_`), id);
    }
  });

  it('the plain pieces travel with the app, all of their files', () => {
    const packs = join(ROOT, 'assets/packs');
    const there = new Set(readdirSync(packs).filter((p) => p.startsWith('clothes')).flatMap((p) => {
      const b = readFileSync(join(packs, p));
      return [...readPackIndex(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer).keys()];
    }));
    const files = readFileSync(join(ROOT, 'src/features/avatar/creator3d/runtime/avatarAssets.ts'), 'utf8');
    for (const sex of SEXES) for (const slot of CLOTH_SLOTS) {
      const id = PLAIN_OUTFIT[sex][slot];
      const entry = new RegExp(`^  ${id}: \\{([^}]*)\\}`, 'm').exec(files);
      assert.ok(entry, id);
      const asked = [...entry[1]!.matchAll(/'(clothes\/[^']+)'/g)].map((m) => m[1]!);
      assert.ok(asked.length >= 3, id);
      for (const f of asked) assert.ok(there.has(f), f);
    }
  });
});
