import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PIXEL_BUDGET, chipWord, classBelow, classOfChip, foundClass, readFinding, shareFor } from '../phone.ts';

test('the name of the chip gives the class of the phone', () => {
  const chips: [string, ReturnType<typeof classOfChip>][] = [
    ['Apple A10 GPU', 'weak'], ['Apple A12 GPU', 'weak'], ['Apple A13 GPU', 'middle'], ['Apple A15 GPU', 'middle'], ['Apple A16 GPU', 'strong'], ['Apple A18 Pro GPU', 'strong'], ['Apple M2', 'strong'],
    ['Adreno (TM) 506', 'weak'], ['Adreno (TM) 610', 'weak'], ['Adreno (TM) 619', 'weak'], ['Adreno (TM) 650', 'middle'], ['Adreno (TM) 660', 'middle'], ['Adreno (TM) 702', 'weak'], ['Adreno (TM) 725', 'middle'], ['Adreno (TM) 740', 'strong'], ['Adreno (TM) 830', 'strong'],
    ['Mali-T830', 'weak'], ['Mali-G52 MC2', 'weak'], ['Mali-G57 MC2', 'weak'], ['Mali-G76 MC4', 'weak'], ['Mali-G78 MP14', 'middle'], ['Mali-G78', 'middle'], ['Mali-G76', 'weak'], ['Mali-G310', 'weak'], ['Mali-G610 MC6', 'middle'], ['Mali-G615 MC2', 'weak'], ['Mali-G715', 'middle'], ['Mali-G720 MC12', 'strong'], ['Immortalis-G720 MC12', 'strong'],
    ['ANGLE (Samsung Xclipse 920) on Vulkan', 'strong'], ['Samsung Xclipse 540', 'middle'], ['PowerVR Rogue GE8320', 'weak'],
    ['', null], ['WebKit WebGL', null], ['Something new', null],
  ];
  for (const [name, want] of chips) assert.equal(classOfChip(name), want, name);
});

test('one class down, and weak stays weak', () => {
  assert.deepEqual([classBelow('strong'), classBelow('middle'), classBelow('weak')], ['middle', 'weak', 'weak']);
});

test('slow matches never take a phone more than one class under its chip', () => {
  assert.equal(foundClass('strong', 'weak'), 'middle', 'an iPhone 14 Pro is no weak phone');
  assert.equal(foundClass('strong', 'middle'), 'middle');
  assert.equal(foundClass('middle', 'weak'), 'weak');
  assert.equal(foundClass('weak', 'strong'), 'weak', 'nor above it');
});

test('the picture is drawn with no more pixels than the class allows, and never as a blur', () => {
  const phone = { w: 390, h: 844 };
  for (const c of ['weak', 'middle', 'strong'] as const) {
    const s = shareFor(phone, 3, PIXEL_BUDGET[c]);
    assert.ok(s < 1 && 390 * 844 * 9 * s * s < PIXEL_BUDGET[c] * 1.03, c);
  }
  assert.equal(shareFor({ w: 360, h: 300 }, 1.5, PIXEL_BUDGET.weak), 1, 'a small view stays sharp');
  assert.equal(shareFor({ w: 1366, h: 1024 }, 3, PIXEL_BUDGET.weak), 1 / 3);
});

test('what was kept is read back; a slow phone gets another chance after two weeks; nonsense is ignored', () => {
  const now = 1e12;
  assert.deepEqual(readFinding('chip:strong', now), { is: 'strong', slow: false });
  assert.deepEqual(readFinding(`slow:weak:${now - 1000}`, now), { is: 'weak', slow: true });
  assert.equal(readFinding(`slow:weak:${now - 15 * 24 * 3600 * 1000}`, now), null);
  for (const x of [null, '', 'chip:', 'chip:huge', 'slow:weak', 'slow:weak:x', 'weak']) assert.equal(readFinding(x, now), null, String(x));
});

test('a chip is counted under one short word that analytics lets through', () => {
  for (const [name, want] of [['Adreno (TM) 610', 'Adreno_610'], ['Apple A14 GPU', 'Apple_A14'], ['Mali-G52 MC2', 'Mali-G52_MC2'], ['ANGLE (Samsung Xclipse 920) on Vulkan', 'Samsung_Xclipse_920_on_Vulkan'], ['', '']] as const) {
    assert.equal(chipWord(name), want);
    if (want) assert.match(want, /^[A-Za-z0-9_./:[\]-]{1,60}$/);
  }
});
