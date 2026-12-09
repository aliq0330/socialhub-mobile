import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';

import type { PlayerAnimation } from '../../../../engine/types.ts';
import { CHARACTER_IDS, CLIP_NAMES, availableOutfits, clipFor, isPartVisible, scaleHipTrack, type TextureManifest } from '../characterSpec.ts';

const ANIMATIONS: PlayerAnimation[] = ['idle', 'walk', 'run', 'wave', 'dance', 'sit', 'stand', 'clap', 'laugh', 'cry', 'celebrate'];

describe('character spike rules', () => {
  it('every world animation resolves to a clip that exists, standing and sitting', () => {
    for (const a of ANIMATIONS) for (const m of ['idle', 'walk', 'run', 'sit'] as const) assert.ok((CLIP_NAMES as readonly string[]).includes(clipFor(a, m).clip), `${a}/${m}`);
  });

  it('flags the animations that have no dedicated clip as approximate', () => {
    for (const a of ['run', 'wave', 'clap', 'laugh', 'cry', 'celebrate'] as const) assert.equal(clipFor(a, 'idle').approximate, true, a);
    for (const a of ['idle', 'walk', 'dance'] as const) assert.equal(clipFor(a, 'idle').approximate, false, a);
    assert.equal(clipFor('idle', 'sit').approximate, false);
  });

  it('sitting always uses a sitting clip, whatever animation was requested', () => {
    for (const a of ANIMATIONS) assert.match(clipFor(a, 'sit').clip, /^Sitting_/);
  });

  it('shows exactly one outfit group at a time and always the head and hair', () => {
    assert.equal(isPartVisible('Body', 'tee'), true);
    assert.equal(isPartVisible('Hair', 'shirt'), true);
    assert.equal(isPartVisible('Top_tee', 'tee'), true);
    assert.equal(isPartVisible('Top_tee', 'shirt'), false);
    assert.equal(isPartVisible('Outfit_original', 'tee'), false);
    assert.equal(isPartVisible('Trousers', 'original'), false);
    assert.equal(isPartVisible('SomethingNew', 'tee'), true);
  });

  it('lists only the outfits a character really has', () => {
    assert.deepEqual(availableOutfits(['Body', 'Hair', 'Outfit_original', 'Skin_original', 'Top_tee', 'Skin_tee', 'Trousers', 'Shoes']), ['original', 'tee']);
  });

  it('scales hip motion around the clip rest pose for another body size', () => {
    const track = [0, 1, 0, 0.1, 1.2, 0.05];
    const same = scaleHipTrack(track, { x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: 0 });
    assert.deepEqual(same, track);
    const taller = scaleHipTrack(track, { x: 0, y: 1, z: 0 }, { x: 0, y: 1.1, z: 0 });
    assert.ok(Math.abs(taller[1]! - 1.1) < 1e-9);
    assert.ok(Math.abs(taller[4]! - (1.1 + 1.1 * 0.2)) < 1e-9);
  });

  it('the prepared asset manifests exist and every texture file is present', () => {
    for (const id of CHARACTER_IDS) {
      const dir = new URL(`../../../../../../../assets/characters/${id}/`, import.meta.url);
      const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', dir), 'utf8')) as TextureManifest;
      assert.equal(manifest.id, id);
      assert.ok(Object.keys(manifest.nodes).length >= 6, id);
      for (const [name, entry] of Object.entries(manifest.nodes)) assert.ok(fs.existsSync(new URL(entry.file, dir)), `${id}/${name}`);
      assert.ok(fs.existsSync(new URL(`../../../../../../../assets/characters/${id}.glb`, import.meta.url)));
    }
    assert.ok(fs.existsSync(new URL('../../../../../../../assets/characters/anims.glb', import.meta.url)));
  });
});
