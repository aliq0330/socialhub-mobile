import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { rawMessage } from '../../../../core/i18n/translate.ts';
import { CLOTHES } from '../engine/clothes.ts';
import { createDefaultCreatorConfig, creatorConfigsEqual } from '../engine/config.ts';
import { COSTUMES } from '../engine/costumes.ts';
import { CREATOR_CLIPS, CREATOR_EYE_COLORS, MAX_UNDO, change, changeBody, outfitOf, rulerTick, rulerValue, signedPercent, startHistory, undo } from '../engine/creatorPanels.ts';
import { EXTRAS, EXTRA_STYLES, extraFits, extraPicture } from '../engine/extras.ts';
import { EYE_COLOR_IDS, FACE_GROUPS, FACE_SLIDERS } from '../engine/face.ts';
import { DESIGN_HEIGHT, clampPitch, clampZoom, layoutFor, lettering, mapY, shortestTurn, studioCamera, studioShot, STUDIO_FOV, upperCase, wrapDegrees } from '../engine/studioShot.ts';
import { STARTER_RACKS, starterConfig, starterOutfit } from '../engine/starterLook.ts';
import { AVATAR_CLIPS, FACE_IDS, SEXES, WING_IDS } from '../engine/types.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..', '..', '..');
const design = layoutFor(DESIGN_HEIGHT, { top: 47, bottom: 34 });

describe('the creator screen on other phones', () => {
  it('is the design itself on the design\'s phone', () => {
    for (const y of [54, 86, 110, 158, 300, 446, 466, 520, 630, 740]) assert.ok(Math.abs(mapY(y, design) - y) < 1e-9, String(y));
  });
  it('keeps the bottom part at the bottom and the header at the top, in order, on small and tall phones', () => {
    for (const [height, top, bottom] of [[667, 20, 0], [780, 24, 24], [852, 59, 34], [956, 62, 34]] as const) {
      const l = layoutFor(height, { top, bottom });
      assert.ok(mapY(54, l) >= top, `${height}: the header is under the status bar`);
      assert.ok(height - mapY(818, l) >= bottom - 8, `${height}: the dock is on the home bar`);
      let last = -Infinity;
      for (const y of [54, 98, 110, 158, 300, 446, 466, 520, 630, 740, 818]) {
        assert.ok(mapY(y, l) > last, `${height}: ${y}`);
        last = mapY(y, l);
      }
      assert.equal(Math.round(mapY(818, l) - mapY(466, l)), 352);
    }
  });
  it('the camera draws the two heights of a shot where the shot says', () => {
    for (const frame of ['half', 'face', 'full', 'saved'] as const) {
      const shot = studioShot(frame, 1.66, 1.5, design);
      const cam = studioCamera(shot, 844, { yaw: 0.4, pitch: 0, zoom: 1 });
      const d = Math.hypot(cam.position[0], cam.position[2]);
      const pxPerMetre = 844 / (2 * d * Math.tan((STUDIO_FOV * Math.PI) / 360));
      assert.ok(Math.abs(422 - (shot[0] - cam.targetY) * pxPerMetre - shot[2]) < 0.01, frame);
      assert.ok(Math.abs(422 - (shot[1] - cam.targetY) * pxPerMetre - shot[3]) < 0.01, frame);
    }
  });
  it('turns the short way and keeps tilt and zoom in range', () => {
    assert.equal(shortestTurn(-14, 160), 174);
    assert.equal(shortestTurn(170, -170), 20);
    assert.equal(shortestTurn(730, 0), -10);
    assert.equal(wrapDegrees(-14), 346);
    assert.deepEqual([clampPitch(9), clampPitch(-9), clampZoom(9), clampZoom(0)], [0.35, -0.12, 1.35, 0.55]);
  });
  it('the big name fits the screen whatever is typed, and Turkish capitals are Turkish', () => {
    for (const name of ['DENİZ', 'MERT', 'A', 'İ', 'AVATAR', 'MÜNEVVER HANIM', 'W'.repeat(40)]) {
      const l = lettering(name, 390, false, design);
      assert.ok(l.size > 0 && l.size <= 210, name);
      assert.ok(l.top >= 109, name);
    }
    assert.ok(lettering('W'.repeat(40), 390, false, design).size * 0.66 * 40 <= 363);
    assert.equal(upperCase('deniz ışık', 'tr'), 'DENİZ IŞIK');
    assert.equal(upperCase('deniz', 'en'), 'DENIZ');
  });
});

describe('the panels', () => {
  it('show every clip and every eye colour exactly once', () => {
    assert.deepEqual([...CREATOR_CLIPS].sort(), [...AVATAR_CLIPS].sort());
    assert.deepEqual([...CREATOR_EYE_COLORS].sort(), [...EYE_COLOR_IDS].sort());
    assert.deepEqual(FACE_GROUPS.flatMap((g) => g.sliders).sort(), [...FACE_SLIDERS].sort());
  });
  it('every face setting has a short name in both languages', () => {
    for (const id of FACE_SLIDERS) for (const l of ['tr', 'en'] as const) assert.ok(rawMessage(l, `avatarCreator.faceShort.${id}`), `${l} ${id}`);
  });
  it('the ruler: signed values, a dead zone in the middle, ticks lit from the middle to the value', () => {
    assert.deepEqual([signedPercent(0.35), signedPercent(-0.2), signedPercent(0)], ['+35', '−20', '0']);
    assert.deepEqual([rulerValue(0, 300), rulerValue(150, 300), rulerValue(154, 300), rulerValue(300, 300), rulerValue(-50, 300), rulerValue(225, 300)], [-1, 0, 0, 1, -1, 0.5]);
    const lit = (v: number) => Array.from({ length: 41 }, (_, i) => rulerTick(i, v)).filter((k) => k.lit).length;
    assert.deepEqual([lit(0), lit(0.35), lit(-1)], [0, 8, 21]);
  });
});

describe('changing the body', () => {
  it('nobody starts undressed, and each body comes back in what it wore', () => {
    const woman = { ...createDefaultCreatorConfig('female'), ...starterOutfit('female', 'u'), bottom: 'female_bottom_plaid_skirt' as const, wings: 'celestial' as const };
    const man = changeBody(woman, 'male', { female: outfitOf(woman) }, 'u');
    assert.equal(man.sex, 'male');
    assert.deepEqual(outfitOf(man), starterOutfit('male', 'u'));
    assert.equal(man.wings, 'celestial');
    // a garment never crosses over to the other body
    for (const id of Object.values(outfitOf(man))) assert.ok(id.startsWith('male_'), id);
    const back = changeBody(man, 'female', { female: outfitOf(woman) }, 'u');
    assert.ok(creatorConfigsEqual(back, woman));
  });
  it('a body whose clothes were all taken off comes back like that', () => {
    assert.equal(changeBody(createDefaultCreatorConfig('male'), 'female', { female: {} }, 'u').top, undefined);
  });
});

describe('the avatar a new account starts with', () => {
  const accounts = Array.from({ length: 2000 }, (_, i) => `0b7c3f2e-9d41-4c55-8a10-${i.toString(16).padStart(12, '0')}`);
  it('is dressed from hair to shoes in garments of its own body, and stays the same for the account', () => {
    for (const id of accounts) {
      const c = starterConfig(id);
      for (const slot of ['top', 'bottom', 'shoes', 'hair'] as const) assert.ok(CLOTHES.some((g) => g.id === c[slot] && g.sex === c.sex && g.slot === slot), `${id} ${slot}`);
      assert.deepEqual(c, starterConfig(id));
    }
  });
  it('differs from account to account: both bodies, every garment on the racks, hundreds of looks', () => {
    const looks = accounts.map(starterConfig);
    assert.ok(new Set(looks.map((c) => JSON.stringify(c))).size > 1000);
    for (const sex of SEXES) {
      const own = looks.filter((c) => c.sex === sex);
      assert.ok(own.length > 800, sex);
      const rack = STARTER_RACKS[sex];
      const worn = new Set(own.flatMap((c) => Object.values(outfitOf(c))));
      for (const id of [...rack.tops.flatMap(([top, bottoms]) => [top, ...bottoms]), ...rack.shoes, ...rack.hair]) assert.ok(worn.has(id), id);
    }
  });
});

describe('undo', () => {
  const look = { config: createDefaultCreatorConfig('female'), name: '' };
  it('takes back one step at a time; a drag of one control is one step', () => {
    let h = startHistory(look);
    h = change(h, { config: { ...look.config, face: { eyeSize: 0.1 } } }, 'eyeSize', 0);
    h = change(h, { config: { ...look.config, face: { eyeSize: 0.4 } } }, 'eyeSize', 900);
    h = change(h, { config: { ...h.look.config, eyeColor: 'green' } }, '', 1000);
    assert.equal(h.past.length, 2);
    h = undo(h);
    assert.equal(h.look.config.eyeColor, undefined);
    assert.equal(h.look.config.face?.eyeSize, 0.4);
    h = undo(h);
    assert.equal(h.look.config.face, undefined);
    assert.equal(undo(h), h);
  });
  it('the same control later, or after an undo, is a new step', () => {
    let h = change(startHistory(look), { name: 'A' }, 'name', 0);
    h = change(h, { name: 'AB' }, 'name', 5000);
    assert.equal(h.past.length, 2);
    h = change(undo(h), { name: 'AC' }, 'name', 5100);
    assert.equal(h.past.length, 2);
  });
  it('picking what is already picked is no step, and the memory is limited', () => {
    let h = startHistory(look);
    assert.equal(change(h, { config: { ...look.config } }, '', 0), h);
    for (let i = 0; i < MAX_UNDO + 9; i += 1) h = change(h, { name: `n${i}` }, '', i);
    assert.equal(h.past.length, MAX_UNDO);
  });
});

describe('the pictures on the cards (assets/avatars/pictures)', () => {
  it('every garment, every costume, the wings, both busts, every face and every clip of both bodies have one, and no picture is left over', () => {
    const extras = SEXES.flatMap((sex) => EXTRA_STYLES.filter((k) => extraFits(k, sex)).flatMap((k) => EXTRAS[k].map((id) => extraPicture(sex, k, id))));
    const names = [...CLOTHES.map((c) => c.id), ...extras, ...COSTUMES.map((c) => `costume_${c.id}`), ...WING_IDS.map((id) => `wings_${id}`), ...FACE_IDS.map((id) => `face_${id}`), ...SEXES.flatMap((s) => [`bust_${s}`, `face_${s}`, ...AVATAR_CLIPS.map((c) => `pose_${s}_${c}`)])];
    const dir = join(ROOT, 'assets', 'avatars', 'pictures');
    assert.deepEqual(readdirSync(dir).sort(), names.map((n) => `${n}.webp`).sort(), 'run: node tools/avatars/pictures/make.mjs');
    const list = readFileSync(join(import.meta.dirname, '..', 'pictures.ts'), 'utf8');
    // the garments' pictures travel in one pack (an app update holds at most 1000 files), the others are ordinary files
    const pack = readFileSync(join(ROOT, 'assets', 'packs', 'avatar-pictures.bin'));
    const packed = JSON.parse(pack.toString('utf8', 8, 8 + pack.readUInt32LE(4))) as Record<string, unknown>;
    assert.deepEqual(Object.keys(packed).sort(), [...CLOTHES.map((c) => c.id), ...extras].map((id) => `pictures/${id}.webp`).sort(), 'run: node tools/packs.mjs');
    for (const n of names) assert.ok(list.includes(`pictures/${n}.webp'`) !== `pictures/${n}.webp` in packed, n);
    for (const n of names) {
      const file = readFileSync(join(dir, `${n}.webp`));
      assert.equal(file.toString('latin1', 8, 12), 'WEBP', n);
      assert.ok(file.length > 1000 && file.length < 60 * 1024, `${n}: ${file.length} bytes`);
    }
    assert.ok(existsSync(join(ROOT, 'node_modules', '@expo-google-fonts', 'anton', '400Regular', 'Anton_400Regular.ttf')));
  });
});
