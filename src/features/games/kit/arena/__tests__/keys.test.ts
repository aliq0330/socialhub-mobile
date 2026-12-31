import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { hasMessage } from '../../../../../core/i18n/translate.ts';
import { balloonsKeys } from '../../../games/balloons/keys.ts';
import { copsrobbersKeys } from '../../../games/copsrobbers/keys.ts';
import { dodgeballKeys } from '../../../games/dodgeball/keys.ts';
import { dragonKeys } from '../../../games/dragon/keys.ts';
import { giantballKeys } from '../../../games/giantball/keys.ts';
import { headballKeys } from '../../../games/headball/keys.ts';
import { hideseekKeys } from '../../../games/hideseek/keys.ts';
import { korebeKeys } from '../../../games/korebe/keys.ts';
import { starshipKeys } from '../../../games/starship/keys.ts';
import { apart, dropped, fromSaved, groundOf, mirrored, rectsOf, resized, SIZES, sizeOf, standard, stickArea, STICK, toSaved, type Ground, type KeyPlan, type Places } from '../keys.ts';

const PLANS: Record<string, KeyPlan> = { balloonsKeys, copsrobbersKeys, dodgeballKeys, dragonKeys, giantballKeys, headballKeys, hideseekKeys, korebeKeys, starshipKeys };
const FLAT = { top: 0, bottom: 21, left: 59, right: 59 };
const UP = { top: 59, bottom: 34, left: 0, right: 0 };
const NONE = { top: 20, bottom: 0, left: 0, right: 0 };
const SCREENS = [[852, 393, FLAT], [932, 430, FLAT], [667, 375, NONE], [740, 360, NONE], [393, 852, UP], [430, 932, UP], [375, 667, NONE], [360, 740, NONE]] as const;
const grounds = (plan: KeyPlan): Ground[] => SCREENS.flatMap(([w, h, i]) => [groundOf(plan, w, h, i, false), groundOf(plan, w, h, i, true)]);
const within = (g: Ground, p: Places): boolean => g.ids.every((k) => { const s = sizeOf(g, k, p[k]![2]); return p[k]![0] >= s.w / 2 - 0.6 && p[k]![0] <= g.field.w - s.w / 2 + 0.6 && p[k]![1] >= s.h / 2 - 0.6 && p[k]![1] <= g.field.h - s.h / 2 + 0.6; });
const fine = (g: Ground, p: Places, why: string) => { assert.ok(apart(g, p), `${why}: keys lie on each other`); assert.ok(within(g, p), `${why}: a key left the field`); };

describe('the keys of the real-time games', () => {
  for (const [name, plan] of Object.entries(PLANS)) {
    it(`${name}: stand apart on every phone, normal and large, also in the mirror`, () => {
      for (const g of grounds(plan)) {
        const p = standard(g);
        const why = `${g.wide ? 'wide' : 'upright'} ${Math.round(g.field.w)}x${Math.round(g.field.h)} u${g.u}`;
        fine(g, p, why);
        fine(g, mirrored(g, p), `${why} mirrored`);
        for (const k of g.keys) assert.ok(hasMessage(k.name), k.name);
        for (const k of g.keys) if (k.id !== 'breath' && k.id !== 'straighten') { const s = sizeOf(g, k.id); assert.ok(Math.min(s.w, s.h) >= 43, `${why}: ${k.id} is too small for a thumb`); }
      }
    });
    it(`${name}: anything may be dragged anywhere, changed in size, and comes back from the phone's memory`, () => {
      let seed = 7;
      const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (const g of grounds(plan)) {
        let p = standard(g);
        for (let i = 0; i < 60; i += 1) {
          const id = g.ids[Math.floor(rand() * g.ids.length)]!;
          p = rand() < 0.3 ? resized(g, p, id, rand() < 0.5 ? 1 : -1) ?? p : dropped(g, p, id, rand() * g.field.w * 1.3 - 40, rand() * g.field.h * 1.3 - 40);
          fine(g, p, `step ${i}`);
        }
        const back = fromSaved(g, JSON.parse(JSON.stringify(toSaved(g, p))));
        for (const k of g.ids) assert.ok(Math.hypot(back[k]![0] - p[k]![0], back[k]![1] - p[k]![1]) < 8 && back[k]![2] === p[k]![2], k);
        // the same layout on another phone
        for (const [w, h, i] of SCREENS) if (w > h === g.wide) { const other = groundOf(plan, w, h, i, false); fine(other, fromSaved(other, toSaved(g, p)), 'another phone'); }
      }
    });
  }
  it('two keys change places when one is dropped on the other, and keep their sizes', () => {
    const g = groundOf(balloonsKeys, 852, 393, FLAT, false);
    const p = standard(g);
    const q = dropped(g, p, 'bomb', p.super![0] + 3, p.super![1] - 2);
    assert.ok(Math.abs(q.bomb![0] - p.super![0]) < 2 && Math.abs(q.super![0] - p.bomb![0]) < 2);
  });
  it('sizes end at their limits', () => {
    const g = groundOf(giantballKeys, 852, 393, FLAT, false);
    let p = standard(g);
    for (let i = 0; i < 20; i += 1) p = resized(g, p, 'pull', -1) ?? p;
    assert.equal(p.pull![2], SIZES.least);
    p = dropped(g, p, 'pull', g.field.w / 2, 40);
    for (let i = 0; i < 20; i += 1) p = resized(g, p, 'pull', 1) ?? p;
    assert.equal(p.pull![2], SIZES.most);
  });
  it('broken or old memory never breaks the keys', () => {
    const g = groundOf(korebeKeys, 852, 393, FLAT, false);
    for (const raw of [null, 3, [], 'x', { run: [2, 0.5] }, { run: ['a', 1] }, { run: [NaN, 0] }]) assert.deepEqual(fromSaved(g, raw), standard(g));
    // one key more than the stored layout knows
    const { dash: _, ...old } = toSaved(g, standard(g));
    fine(g, fromSaved(g, old), 'old layout');
  });
  it('the mirror keeps left at the left', () => {
    const g = groundOf(hideseekKeys, 393, 852, UP, false);
    const m = mirrored(g, standard(g));
    assert.ok(m.spinLeft![0] < m.spinRight![0] && m[STICK]![0] > g.field.w / 2);
  });
  it('the thumb finds the stick around its place, inside the screen', () => {
    for (const [w, h, i] of SCREENS) {
      const g = groundOf(copsrobbersKeys, w, h, i, false);
      for (const p of [standard(g), mirrored(g, standard(g)), dropped(g, standard(g), STICK, g.field.w / 2, 0)]) {
        const stick = rectsOf(g, p)[STICK]!;
        const { area, rest } = stickArea(g, stick, { w, h });
        assert.ok(area.x >= 0 && area.x + area.w <= w && area.y + area.h <= h, JSON.stringify(area));
        assert.ok(Math.abs(area.x + rest.x - stick.x - stick.w / 2) < 0.01 && rest.x > 0 && rest.x < area.w && rest.y > 0 && rest.y < area.h);
      }
    }
  });
});
