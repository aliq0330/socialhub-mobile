import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BUTTONS, HUD_ITEMS, LAYOUT_PRESETS, OPACITY_RANGE, SCALE_RANGE, TOP_BUTTONS, cleanLayout, crowded, editButtons, editItem, movedTo, presetLayout, resolvePlaces, snapTo, type ScreenFrame } from '../layout.ts';
import { defaultSettings, sanitizeSettings } from '../settingsModel.ts';

const PHONES: [string, number, number, number][] = [
  ['iPhone SE', 667, 375, 0],
  ['iPhone 13', 844, 390, 47],
  ['iPhone 16 Pro Max', 956, 440, 62],
  ['small Android', 740, 360, 0],
  ['iPad', 1180, 820, 0],
];
const frame = (w: number, h: number, side: number, more: Partial<ScreenFrame> = {}): ScreenFrame => ({ width: w, height: h, insets: { top: 0, left: side, right: side, bottom: side ? 21 : 0 }, buttonScale: 1, leftHanded: false, ...more });

describe('where the buttons sit', () => {
  it('keeps everything on the screen and no two buttons on top of each other, in every ready-made arrangement', () => {
    for (const [name, w, h, side] of PHONES)
      for (const preset of LAYOUT_PRESETS)
        for (const leftHanded of [false, true]) {
          const s = frame(w, h, side, { leftHanded });
          const p = resolvePlaces(presetLayout(preset), s);
          for (const id of HUD_ITEMS) {
            assert.ok(p[id].x - p[id].w / 2 >= 0 && p[id].x + p[id].w / 2 <= w, `${name} ${preset} ${id} x`);
            assert.ok(p[id].y - p[id].h / 2 >= 0 && p[id].y + p[id].h / 2 <= h, `${name} ${preset} ${id} y`);
          }
          if (!leftHanded) assert.deepEqual([...crowded(p)], [], `${name} ${preset}`);
        }
  });

  it('puts an item where it was dropped, on this screen and at the same share of another one', () => {
    const s = frame(844, 390, 47);
    const c = movedTo('fire', 300, 120, s);
    const p = resolvePlaces({ fire: c }, s).fire;
    assert.ok(Math.hypot(p.x - 300, p.y - 120) < 0.2);
    const wide = resolvePlaces({ fire: c }, frame(1688, 780, 0)).fire;
    assert.ok(Math.hypot(wide.x - 600, wide.y - 240) < 0.4);
  });

  it('mirrors buttons for a left-handed player, not the panels, and drops them where the finger is', () => {
    const s = frame(844, 390, 0, { leftHanded: true });
    const p = resolvePlaces({}, s);
    assert.ok(p.fire.x < 200 && p.stick.x > 600);
    assert.ok(p.vitals.x < 200);
    assert.ok(Math.abs(resolvePlaces({ jump: movedTo('jump', 250, 100, s) }, s).jump.x - 250) < 0.2);
  });

  it('pulls an item that was made bigger at the edge back onto the screen', () => {
    const s = frame(667, 375, 0);
    const p = resolvePlaces({ fire: { x: 1, y: 1, scale: SCALE_RANGE[1] } }, s).fire;
    assert.ok(p.x + p.w / 2 <= 667 && p.y + p.h / 2 <= 375);
  });

  it('moves the health up when there is no map', () => {
    const s = frame(844, 390, 0);
    assert.ok(resolvePlaces({}, s, { map: false }).vitals.y < resolvePlaces({}, s).vitals.y);
    assert.ok(resolvePlaces({}, s, { map: false }).map.hidden);
  });

  it('snaps to the middle line of another item and tells which buttons are too close', () => {
    const s = frame(844, 390, 0);
    const p = resolvePlaces({}, s);
    const near = snapTo('aim', p.jump.x + 4, 100, p, s);
    assert.equal(near.lineX, p.jump.x);
    assert.equal(near.x, p.jump.x);
    assert.equal(snapTo('aim', 377, 263.5, p, s).lineX, null);
    const over = resolvePlaces({ jump: movedTo('jump', p.fire.x + 5, p.fire.y, s) }, s);
    assert.deepEqual([...crowded(over)].sort(), ['fire', 'jump']);
  });
});

describe('what is kept of a layout', () => {
  it('drops broken values, unknown items and changes that change nothing', () => {
    assert.deepEqual(cleanLayout({ fire: { x: 0.5, y: 'a', scale: 99, opacity: 0 }, rocket: { x: 1 }, jump: { scale: 1, opacity: 1 }, aim: null }), { fire: { scale: SCALE_RANGE[1], opacity: OPACITY_RANGE[0] } });
    assert.deepEqual(cleanLayout('x'), {});
  });

  it('changes one item or every button, and goes back to the game’s own', () => {
    const one = editItem({ fire: { x: 0.5, y: 0.5 } }, 'fire', { opacity: 0.4 });
    assert.deepEqual(one, { fire: { x: 0.5, y: 0.5, opacity: 0.4 } });
    const all = editButtons(one, { opacity: 0.7 });
    assert.equal(all.fire?.x, 0.5);
    assert.ok([...BUTTONS, ...TOP_BUTTONS].every((id) => all[id]?.opacity === 0.7));
    assert.equal(all.map, undefined);
    assert.deepEqual(editButtons({ jump: { scale: 1.4 } }, { scale: 1 }), {});
  });

  it('never hides what the game cannot be played or left without', () => {
    for (const id of ['stick', 'fire', 'pause'] as const) {
      assert.deepEqual(cleanLayout({ [id]: { hidden: true } }), {});
      assert.equal(resolvePlaces({ [id]: { hidden: true } }, frame(844, 390, 0))[id].hidden, false);
    }
    assert.equal(resolvePlaces({ fire2: { hidden: true } }, frame(844, 390, 0)).fire2.hidden, true);
    assert.ok(BUTTONS.length + TOP_BUTTONS.length < HUD_ITEMS.length);
  });

  it('is stored with the settings: three layouts, and older settings without them still open', () => {
    const base = defaultSettings();
    assert.equal(base.controls.layouts.length, 3);
    const old = JSON.parse(JSON.stringify(base)) as { controls: Record<string, unknown> };
    delete old.controls.layouts;
    delete old.controls.layout;
    assert.deepEqual(sanitizeSettings(old).controls.layouts, [{}, {}, {}]);
    const own = sanitizeSettings({ ...base, controls: { ...base.controls, layout: 7, layouts: [{}, { fire: { x: 0.4, y: 0.4 } }] } });
    assert.equal(own.controls.layout, 2);
    assert.deepEqual(own.controls.layouts, [{}, { fire: { x: 0.4, y: 0.4 } }, {}]);
  });
});
