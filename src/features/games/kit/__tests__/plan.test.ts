import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';
import * as THREE from 'three';

import { plainMaterial, plainScene, uncoated } from '../stage/plain.ts';
import { planOf, shareOf } from '../stage/plan.ts';
import { QUALITIES, ULTRA_GAMES, qualitiesOf } from '../options.ts';

const PHONE = { w: 390, h: 844 };
const pixels = (share: number) => PHONE.w * PHONE.h * 9 * share * share;

describe('what a quality costs', () => {
  it('automatic follows the phone: an old one gets simple materials and few pixels', () => {
    assert.equal(planOf('auto', 'weak').plain, true);
    assert.equal(planOf('auto', 'middle').plain, false);
    assert.equal(planOf('auto', 'middle').coat, false);
    assert.equal(planOf('auto', 'strong').detail, 1);
    const [weak, middle, strong] = (['weak', 'middle', 'strong'] as const).map((c) => pixels(shareOf(planOf('auto', c), 'auto', PHONE, 3)));
    assert.ok(weak! < 500_000 && middle! < 1_100_000 && strong! < 2_400_000 && weak! < middle! && middle! < strong!);
  });
  it('a quality chosen by hand means the same on every phone, and each step is cheaper', () => {
    const steps = (['high', 'medium', 'low', 'verylow'] as const).map((q) => { assert.deepEqual(planOf(q, 'weak'), planOf(q, 'strong')); return pixels(shareOf(planOf(q, 'weak'), 'auto', PHONE, 3)); });
    for (let i = 1; i < steps.length; i += 1) assert.ok(steps[i]! < steps[i - 1]! * 0.7, String(steps));
    assert.equal(shareOf(planOf('high', 'weak'), 'auto', PHONE, 3), 1);
  });
  it('the player\'s own resolution wins', () => {
    assert.equal(shareOf(planOf('auto', 'weak'), '100', PHONE, 3), 1);
    assert.equal(shareOf(planOf('high', 'strong'), '35', PHONE, 3), 0.35);
  });
});

describe('simple materials', () => {
  it('are the same objects, so a scene can go on changing them', () => {
    const m = new THREE.MeshPhysicalMaterial({ color: '#804020', roughness: 0.2, clearcoat: 1, normalMap: new THREE.Texture() });
    const before = m.version;
    assert.equal(plainMaterial(m), true);
    const x = m as unknown as THREE.MeshPhongMaterial & { isMeshStandardMaterial: boolean; isMeshPhysicalMaterial: boolean };
    assert.deepEqual([x.type, x.isMeshPhongMaterial, x.isMeshStandardMaterial, x.isMeshPhysicalMaterial], ['MeshPhongMaterial', true, false, false]);
    assert.ok(x.shininess > 6 && x.specular instanceof THREE.Color && x.normalMap === null && m.clearcoat === 0 && m.version > before);
    assert.equal(m.color.getHexString(), '804020');
    assert.equal(plainMaterial(m), false, 'only once');
  });
  it('dull things need no highlight, other materials stay as they are', () => {
    const dull = new THREE.MeshStandardMaterial({ roughness: 0.95 });
    plainMaterial(dull);
    assert.equal(dull.type as string, 'MeshLambertMaterial');
    for (const m of [new THREE.MeshBasicMaterial(), new THREE.MeshLambertMaterial(), new THREE.ShaderMaterial()]) assert.equal(plainMaterial(m), false);
  });
  it('a whole scene: every material once, the lamps make up for the room', () => {
    const scene = new THREE.Scene();
    const shared = new THREE.MeshStandardMaterial();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), shared), new THREE.Mesh(new THREE.BoxGeometry(), [shared, new THREE.MeshPhysicalMaterial({ clearcoat: 1 })]));
    let told = 0;
    scene.userData.withoutRoom = () => { told += 1; };
    scene.environment = new THREE.Texture();
    uncoated(scene);
    assert.equal(((scene.children[1] as THREE.Mesh).material as THREE.MeshPhysicalMaterial[])[1]!.clearcoat, 0);
    plainScene(scene);
    assert.equal(told, 1);
    assert.equal(scene.environment, null);
    scene.traverse((o) => { for (const m of [(o as THREE.Mesh).material].flat()) if (m) assert.equal((m as THREE.MeshStandardMaterial).isMeshStandardMaterial, false); });
  });
});

describe('the finest picture', () => {
  it('is offered only where the scene has it, and no phone gets it by itself', () => {
    for (const c of ['weak', 'middle', 'strong'] as const) assert.ok(!planOf('auto', c).ultra);
    for (const q of QUALITIES) assert.equal(planOf(q, 'strong').ultra ?? false, q === 'ultra');
    for (const id of ULTRA_GAMES) assert.ok(qualitiesOf(id).includes('ultra') && /finish:/.test(readFileSync(`src/features/games/games/${id}/view/scene.ts`, 'utf8')), id);
    assert.ok(!qualitiesOf('copsrobbers').includes('ultra'));
  });
});

describe('how heavy a 3D game may be (tools/perf/games.json)', () => {
  const most = JSON.parse(readFileSync('tools/perf/games.json', 'utf8')) as Record<string, Record<string, { draws: number; triangles: number; pictures: number }>>;
  const ROOT = 'src/features/games/games';
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}/${f.name}`) : f.name.endsWith('.tsx') ? [`${dir}/${f.name}`] : []));
  it('every game on the shared stage was measured', () => {
    const on3d = readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).filter((id) => files(`${ROOT}/${id}`).some((f) => /<Stage3D\b|<CardStage\b/.test(readFileSync(f, 'utf8'))));
    assert.ok(on3d.length >= 20);
    for (const id of on3d) assert.ok(most[id]?.auto && most[id]?.low, `${id}: node tools/perf/games.cjs <folder> ${id} auto,low --save`);
  });
  it('none is heavier than a phone should carry; an old phone gets much less', () => {
    for (const [id, q] of Object.entries(most)) {
      assert.ok(q.auto!.draws <= 120 && q.auto!.triangles <= 350 && q.auto!.pictures <= 240, id);
      assert.ok(q.low!.draws <= 90 && q.low!.triangles <= 150 && q.low!.pictures <= 90, id);
    }
  });
});
