import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { AVATAR_CATALOG } from '../catalog/catalog.ts';
import { ANIMATIONS, ANIMATION_IDS, AnimationController } from '../domain/animation.ts';
import { validateAssetManifest, type AssetManifest } from '../domain/assetManifest.ts';
import {
  applyLook,
  categoriesFor,
  configToRow,
  configsEqual,
  createDefaultAvatar,
  equipItem,
  getWorn,
  listItems,
  normalizeAvatarConfig,
  recolorSlot,
  resolveVisibleOutfit,
  rowToConfig,
  setCharacterType,
  snapshotLook,
  toggleFavorite,
  unequipSlot,
  updateBodyScale,
  updateFace,
  updateHair,
  validateAvatarConfig,
} from '../domain/avatarLogic.ts';
import { buildSceneRecipe } from '../domain/sceneRecipe.ts';
import { BODY_RANGES, type AvatarConfig } from '../domain/types.ts';
import { setActiveLanguage } from '../../../core/i18n/translate.ts';

// These tests assert the English wording; the Turkish wording is covered in src/core/i18n/__tests__.
setActiveLanguage('en');

const male = () => createDefaultAvatar('masculine');
const female = () => createDefaultAvatar('feminine');
const must = (c: AvatarConfig, id: string, color?: string) => {
  const r = equipItem(c, id, color);
  assert.equal(r.ok, true, `equip ${id}`);
  return r.ok ? r.config : c;
};

describe('avatar creation', () => {
  it('creates a valid default avatar for every character type', () => {
    for (const type of AVATAR_CATALOG.characterTypes) {
      const config = createDefaultAvatar(type.id);
      assert.deepEqual(validateAvatarConfig(config), [], type.id);
      assert.equal(config.bodyModelId, type.bodyModelId);
      assert.equal(config.schemaVersion, 1);
    }
  });
  it('falls back to the first type for an unknown type id', () => {
    assert.equal(createDefaultAvatar('robot').characterType, 'masculine');
  });
  it('defaults never share state between avatars', () => {
    const a = male();
    const b = male();
    a.outfit.slots.top = undefined;
    assert.ok(b.outfit.slots.top);
  });
  it('every catalogue default item exists, fits its type and has a valid colour', () => {
    for (const type of AVATAR_CATALOG.characterTypes) assert.deepEqual(validateAvatarConfig(createDefaultAvatar(type.id)), []);
  });
  it('catalogue ids are unique and every item has a usable palette', () => {
    const ids = AVATAR_CATALOG.items.map((i) => i.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const item of AVATAR_CATALOG.items) assert.ok((AVATAR_CATALOG.palettes[item.palette] ?? []).length > 0, item.id);
  });
  it('covers all 14 required clothing categories, each with items', () => {
    const required = ['top', 'bottom', 'shoes', 'outerwear', 'suit', 'dress', 'wedding_dress', 'sportswear', 'casualwear', 'accessory', 'hat', 'glasses', 'bag', 'jewelry'];
    for (const id of required) assert.ok(AVATAR_CATALOG.items.some((i) => i.category === id), id);
  });
});

describe('physical appearance', () => {
  it('changes face parts, hair and skin, one at a time', () => {
    let c = male();
    c = updateFace(c, 'nose', 'broad');
    c = updateFace(c, 'eyeColor', 'green');
    c = updateHair(c, { style: 'quiff', color: 'black' });
    assert.deepEqual([c.face.nose, c.face.eyeColor, c.hair.style, c.hair.color], ['broad', 'green', 'quiff', 'black']);
    assert.deepEqual(validateAvatarConfig(c), []);
  });
  it('clamps proportion sliders to their range', () => {
    const c = updateBodyScale(male(), 'height', 5);
    assert.equal(c.body.height, BODY_RANGES.height.max);
    assert.equal(updateBodyScale(c, 'head', -1).body.head, BODY_RANGES.head.min);
    assert.equal(updateBodyScale(male(), 'shoulders', 1.0449).body.shoulders, 1.04);
  });
  it('validation rejects unknown options and out-of-range values', () => {
    const c = male();
    c.face.shape = 'cube';
    c.body.height = 3;
    const issues = validateAvatarConfig(c);
    assert.ok(issues.some((i) => /face shape/.test(i)));
    assert.ok(issues.some((i) => /height/.test(i)));
  });
});

describe('character type switching', () => {
  it('keeps compatible choices and resets incompatible ones, and reports what changed', () => {
    let c = male();
    c = updateHair(c, { style: 'quiff' });
    c = must(c, 'top.tee', 'red');
    const r = setCharacterType(c, 'feminine');
    assert.equal(r.config.characterType, 'feminine');
    assert.equal(r.config.bodyModelId, 'body.feminine.v1');
    assert.notEqual(r.config.hair.style, 'quiff');
    assert.ok(r.notes.some((n) => /Hair/.test(n)));
    assert.equal(getWorn(r.config, 'top')?.colorId, 'red', 'compatible top stays');
    assert.deepEqual(validateAvatarConfig(r.config), []);
  });
  it('removes items that do not fit the new type', () => {
    const c = must(male(), 'suit.tux');
    const r = setCharacterType(c, 'feminine');
    assert.equal(getWorn(r.config, 'fullBody'), undefined);
    assert.ok(r.notes.some((n) => /Tuxedo/.test(n)));
  });
  it('removes facial hair when switching to a type without it', () => {
    const c = { ...male(), facialHair: { style: 'beard', color: 'black' } };
    assert.equal(setCharacterType(c, 'feminine').config.facialHair.style, 'none');
  });
  it('is a no-op for the same or an unknown type', () => {
    const c = male();
    assert.equal(setCharacterType(c, 'masculine').config, c);
    assert.equal(setCharacterType(c, 'robot').config, c);
  });
  it('offers only matching options and items per type', () => {
    const maleItems = listItems({ typeId: 'masculine' }).map((i) => i.id);
    assert.ok(!maleItems.includes('dress.evening'));
    assert.ok(listItems({ typeId: 'feminine' }).some((i) => i.id === 'dress.evening'));
    assert.ok(categoriesFor('masculine').every((c) => listItems({ typeId: 'masculine', category: c.id }).length > 0));
  });
});

describe('outfit changes', () => {
  it('changing the top does NOT remove the bottom or shoes', () => {
    const before = male();
    const after = must(before, 'top.hoodie', 'green');
    assert.equal(getWorn(after, 'top')?.itemId, 'top.hoodie');
    assert.deepEqual(getWorn(after, 'bottom'), getWorn(before, 'bottom'));
    assert.deepEqual(getWorn(after, 'shoes'), getWorn(before, 'shoes'));
  });
  it('can take an item off and put another on', () => {
    let c = unequipSlot(male(), 'top');
    assert.equal(getWorn(c, 'top'), undefined);
    assert.ok(getWorn(c, 'bottom'));
    c = must(c, 'top.sweater');
    assert.equal(getWorn(c, 'top')?.itemId, 'top.sweater');
  });
  it('recolours only the chosen slot, and only with colours its palette allows', () => {
    const c = male();
    const r = recolorSlot(c, 'top', 'red');
    assert.equal(getWorn(r, 'top')?.colorId, 'red');
    assert.deepEqual(getWorn(r, 'bottom'), getWorn(c, 'bottom'));
    assert.equal(recolorSlot(c, 'top', 'gold'), c, 'gold is not in the clothing palette');
    assert.equal(recolorSlot(unequipSlot(c, 'hat'), 'hat', 'red').accessories.slots.hat, undefined);
  });
  it('equipping does not mutate the original config', () => {
    const c = male();
    const copy = JSON.stringify(c);
    must(c, 'top.hoodie');
    assert.equal(JSON.stringify(c), copy);
  });
  it('a full-body piece hides top and bottom without deleting them; they come back afterwards', () => {
    let c = female();
    const topBefore = getWorn(c, 'top');
    c = must(c, 'dress.evening');
    const visible = resolveVisibleOutfit(c);
    assert.deepEqual(visible.hidden.sort(), ['bottom', 'top']);
    assert.ok(!visible.layers.some((l) => l.slot === 'top' || l.slot === 'bottom'));
    assert.ok(visible.layers.some((l) => l.slot === 'shoes'), 'shoes stay');
    assert.deepEqual(getWorn(c, 'top'), topBefore, 'top is remembered');
    c = unequipSlot(c, 'fullBody');
    assert.ok(resolveVisibleOutfit(c).layers.some((l) => l.slot === 'top'));
  });
  it('choosing a top while wearing a dress takes the dress off and restores the remembered bottom', () => {
    let c = must(female(), 'dress.sun');
    const bottom = getWorn(c, 'bottom');
    c = must(c, 'top.tank');
    assert.equal(getWorn(c, 'fullBody'), undefined);
    assert.deepEqual(getWorn(c, 'bottom'), bottom);
    assert.equal(resolveVisibleOutfit(c).hidden.length, 0);
  });
  it('shoes, outerwear and accessories are independent of the full-body rule', () => {
    let c = must(female(), 'dress.sun');
    c = must(c, 'outer.coat');
    c = must(c, 'shoes.heels');
    assert.ok(getWorn(c, 'fullBody'));
    assert.ok(getWorn(c, 'outerwear'));
  });
  it('rejects unknown and incompatible items without changing anything', () => {
    assert.deepEqual(equipItem(male(), 'nope.item'), { ok: false, reason: 'unknown_item' });
    assert.deepEqual(equipItem(male(), 'dress.evening'), { ok: false, reason: 'incompatible' });
  });
  it('accessories sit in their own slots', () => {
    let c = must(male(), 'hat.cap');
    c = must(c, 'glasses.sun', 'smoke');
    c = must(c, 'bag.backpack');
    c = must(c, 'jewel.necklace');
    assert.deepEqual(['hat', 'glasses', 'bag', 'jewelry'].map((s) => getWorn(c, s as never)?.itemId), ['hat.cap', 'glasses.sun', 'bag.backpack', 'jewel.necklace']);
    assert.ok(getWorn(c, 'top'), 'clothes untouched');
    assert.deepEqual(validateAvatarConfig(c), []);
  });
  it('keeps the colour when the same item is re-equipped without a colour', () => {
    const c = must(male(), 'top.tee', 'purple');
    assert.equal(getWorn(must(c, 'top.tee'), 'top')?.colorId, 'purple');
  });
  it('draws layers in a stable bottom-to-top order', () => {
    let c = must(male(), 'outer.jacket');
    c = must(c, 'hat.cap');
    const order = resolveVisibleOutfit(c).layers.map((l) => l.slot);
    assert.ok(order.indexOf('top') < order.indexOf('outerwear'));
    assert.ok(order.indexOf('outerwear') < order.indexOf('hat'));
  });
});

describe('saved looks and favourites', () => {
  it('a saved look restores the outfit later, leaving the body and face alone', () => {
    let c = must(must(male(), 'top.hoodie', 'orange'), 'hat.beanie');
    const look = snapshotLook(c);
    let changed = updateFace(must(c, 'top.shirt', 'white'), 'nose', 'broad');
    changed = unequipSlot(changed, 'hat');
    const r = applyLook(changed, look);
    assert.equal(getWorn(r.config, 'top')?.itemId, 'top.hoodie');
    assert.equal(getWorn(r.config, 'top')?.colorId, 'orange');
    assert.equal(getWorn(r.config, 'hat')?.itemId, 'hat.beanie');
    assert.equal(r.config.face.nose, 'broad');
  });
  it('a snapshot is detached from later edits', () => {
    const c = male();
    const look = snapshotLook(c);
    c.outfit.slots.top = undefined;
    assert.ok(look.outfit.slots.top);
  });
  it('applying a look skips items that do not fit and says so', () => {
    const look = snapshotLook(must(female(), 'dress.evening'));
    const r = applyLook(male(), look);
    assert.equal(getWorn(r.config, 'fullBody'), undefined);
    assert.ok(r.notes.length > 0);
  });
  it('toggles favourites without mutating the old set', () => {
    const empty = new Set<string>();
    const one = toggleFavorite(empty, 'top.tee');
    assert.ok(one.has('top.tee') && !empty.has('top.tee'));
    assert.ok(!toggleFavorite(one, 'top.tee').has('top.tee'));
  });
  it('filters by favourites and category', () => {
    const favs = new Set(['top.tee', 'hat.cap']);
    assert.deepEqual(listItems({ typeId: 'masculine', onlyFavorites: true, favorites: favs }).map((i) => i.id).sort(), ['hat.cap', 'top.tee']);
    assert.ok(listItems({ typeId: 'masculine', category: 'shoes' }).every((i) => i.category === 'shoes'));
    assert.ok(listItems({ typeId: 'masculine', category: 'sportswear' }).some((i) => i.slot === 'bottom'));
  });
});

describe('loading, storing and versions', () => {
  it('survives a round trip through the database row shape', () => {
    let c = must(must(male(), 'top.hoodie', 'red'), 'glasses.round', 'amber');
    c = updateBodyScale(updateHair(updateFace(c, 'lips', 'full'), { style: 'curly', color: 'auburn' }), 'height', 1.07);
    const row = configToRow('user-1', c);
    assert.equal(row.user_id, 'user-1');
    assert.equal(row.character_type, 'masculine');
    assert.ok('hair' in row.hair_config);
    assert.ok(configsEqual(rowToConfig(JSON.parse(JSON.stringify(row))), c));
  });
  it('the same config always reloads identically (reproducible character)', () => {
    const c = must(female(), 'dress.evening', 'burgundy');
    const again = rowToConfig(JSON.parse(JSON.stringify(configToRow('u', c))));
    assert.ok(configsEqual(c, again));
  });
  it('normalisation repairs garbage instead of throwing', () => {
    for (const bad of [null, undefined, 42, 'x', [], {}, { skin: 3, body: { height: 'tall' }, outfit: { slots: 'x' } }]) {
      const c = normalizeAvatarConfig(bad);
      assert.deepEqual(validateAvatarConfig(c), [], JSON.stringify(bad));
    }
  });
  it('keeps unknown item ids from a newer app version, but never renders them', () => {
    const stored = { ...male(), outfit: { slots: { top: { itemId: 'top.future-cape', colorId: 'red' } } } };
    const c = normalizeAvatarConfig(stored);
    assert.equal(getWorn(c, 'top')?.itemId, 'top.future-cape');
    assert.ok(validateAvatarConfig(c).some((i) => /Unknown item/.test(i)), 'not savable until fixed');
  });
  it('clamps stored out-of-range sliders', () => {
    assert.equal(normalizeAvatarConfig({ body: { height: 9 } }).body.height, BODY_RANGES.height.max);
  });
  it('rejects ids that could carry markup', () => {
    assert.equal(normalizeAvatarConfig({ hair: { style: '<script>' } }).hair.style, createDefaultAvatar().hair.style);
  });
  it('a missing outfit uses defaults, an explicitly empty one stays empty', () => {
    assert.ok(normalizeAvatarConfig({ characterType: 'masculine' }).outfit.slots.top);
    assert.equal(normalizeAvatarConfig({ outfit: { slots: {} } }).outfit.slots.top, undefined);
  });
  it('configsEqual ignores key order', () => {
    const a = male();
    const b = JSON.parse(JSON.stringify(a)) as AvatarConfig;
    b.face = Object.fromEntries(Object.entries(b.face).reverse()) as AvatarConfig['face'];
    assert.ok(configsEqual(a, b));
    assert.ok(!configsEqual(a, updateFace(a, 'nose', 'broad')));
  });
});

describe('animation controller', () => {
  const all = [...ANIMATION_IDS];
  it('declares every required animation id', () => {
    for (const id of ['idle', 'walk', 'run', 'wave', 'dance', 'sit', 'stand', 'clap', 'laugh', 'cry', 'celebrate']) assert.ok(id in ANIMATIONS, id);
  });
  it('refuses animations the renderer cannot play', () => {
    const controller = new AnimationController(['idle']);
    assert.deepEqual(controller.play('dance'), { ok: false, reason: 'unsupported' });
    assert.equal(controller.getState().current, 'idle');
  });
  it('one-shots return to the base animation', () => {
    const controller = new AnimationController(all);
    controller.play('walk');
    controller.play('wave');
    assert.equal(controller.getState().current, 'wave');
    controller.update(1);
    assert.equal(controller.getState().current, 'wave');
    controller.update(1.5);
    assert.equal(controller.getState().current, 'walk');
  });
  it('loops keep playing and time wraps', () => {
    const controller = new AnimationController(all);
    controller.play('run');
    controller.update(0.5);
    controller.update(0.5);
    assert.equal(controller.getState().current, 'run');
    assert.ok(controller.getState().time < ANIMATIONS.run.duration);
  });
  it('notifies subscribers and stops after unsubscribe', () => {
    const controller = new AnimationController(all);
    const seen: string[] = [];
    const off = controller.subscribe((s) => seen.push(s.current));
    controller.play('sit');
    off();
    controller.play('dance');
    assert.deepEqual(seen, ['sit']);
  });
  it('ignores non-positive time steps', () => {
    const controller = new AnimationController(all);
    const before = controller.getState();
    assert.equal(controller.update(0), before);
    assert.equal(controller.update(-1), before);
  });
});

describe('asset manifest and 3D scene recipe', () => {
  const manifest = JSON.parse(readFileSync(new URL('../assets/asset-manifest.json', import.meta.url), 'utf8')) as AssetManifest;
  it('the shipped manifest is valid and records a licence for every pack', () => {
    assert.deepEqual(validateAssetManifest(manifest), []);
    assert.ok(manifest.packs.every((p) => p.license.id));
  });
  it('no unverified-licence pack ships files', () => {
    for (const pack of manifest.packs) if (!pack.license.verified) assert.equal(pack.files.length, 0, pack.id);
  });
  it('refuses a pack with files but an unverified licence, and unsafe paths', () => {
    const bad = {
      schemaVersion: 1,
      packs: [{ id: 'pack/x1', name: 'x', version: '1', status: 'active', renderer: 'three', license: { id: 'CC0-1.0', name: 'x', url: null, verified: false }, source: null, files: [{ id: 'body.a', kind: 'body', format: 'glb', path: '../etc/passwd' }] }],
    };
    const issues = validateAssetManifest(bad);
    assert.ok(issues.some((i) => /not verified/.test(i)));
    assert.ok(issues.some((i) => /unsafe path/.test(i)));
    assert.ok(validateAssetManifest({ schemaVersion: 1, packs: [{ id: 'pack/y1', license: {} }] }).length > 0);
  });
  it('the recipe is honest: no GLB files are bundled, so 3D is not ready and it says why', () => {
    const recipe = buildSceneRecipe(male(), manifest);
    assert.equal(recipe.ready, false);
    assert.ok(recipe.missing.length > 0);
    assert.equal(recipe.body.id, 'body.masculine.v1');
    assert.equal(recipe.skinColor, '#D9A877');
    assert.ok(recipe.parts.some((p) => p.itemId === 'top.tee' && p.tint));
  });
  it('the recipe becomes ready once every file is declared (and hides covered pieces)', () => {
    const c = must(female(), 'dress.sun');
    const file = (id: string, kind: 'body' | 'outfit' | 'hair') => ({ id, kind, format: 'glb' as const, path: `${id}.glb` });
    const ids = [{ id: c.bodyModelId, kind: 'body' as const }, { id: `hair.${c.hair.style}`, kind: 'hair' as const }, ...resolveVisibleOutfit(c).layers.map((l) => ({ id: l.itemId, kind: 'outfit' as const }))];
    const full: AssetManifest = {
      schemaVersion: 1,
      packs: [{ id: 'pack/test1', name: 't', version: '1', status: 'active', renderer: 'three', license: { id: 'CC0-1.0', name: 't', url: null, verified: true }, source: null, files: ids.map((x) => file(x.id, x.kind)) }],
    };
    const recipe = buildSceneRecipe(c, full);
    assert.equal(recipe.ready, true, recipe.missing.join(';'));
    assert.ok(!recipe.parts.some((p) => p.slot === 'top'));
    assert.deepEqual(validateAssetManifest(full), []);
  });
});
