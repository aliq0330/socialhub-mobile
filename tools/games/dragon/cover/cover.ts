// The picture on the game's card, taken of the game's own dragon and egg (tools/games/dragon/cover/run.mjs).
import * as THREE from 'three';
import { loadModel, loadPicture } from '@/features/games/kit/stage/assets';
import { REST_POSE, createDragon } from '@/features/games/games/dragon/view/dragon';
import { createEgg } from '@/features/games/games/dragon/view/egg';
import { DRAGONS, EGGS } from '@/features/games/games/dragon/skins';

const model = require('../../../../assets/games/dragon/dragon.glb'), skin = require('../../../../assets/games/dragon/dragon.jpg'), dyes = require('../../../../assets/games/dragon/dragon_dye.jpg');
(async () => {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(1024, 1024); renderer.setClearColor(0, 0); document.body.appendChild(renderer.domElement);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.3;
  const [root, picture, dye] = await Promise.all([loadModel(model), loadPicture(skin), loadPicture(dyes, { color: false })]);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#FFE6D6', '#D2502A', 2.1));
  for (const [c, p, at] of [['#FFF2DC', 3.0, [-4, 7, 8]], ['#8FA8FF', 2.4, [6, 3, -5]], ['#FF8A3C', 1.6, [2, -6, 5]]] as const) { const l = new THREE.DirectionalLight(c, p); l.position.set(at[0], at[1], at[2]); scene.add(l); }
  const dragon = createDragon({ root, picture, dye }, DRAGONS.ruby!, 1);
  dragon.root.rotation.set(-0.30, -0.42, 0.04);
  for (let i = 0; i < 11; i += 1) dragon.update(1 / 30, { ...REST_POSE, beat: 0.5, jaw: 0.8, nod: 0.42, turn: 0.35, curl: 0 });
  scene.add(dragon.root);
  const egg = createEgg(EGGS.gold!, '#F0420A', 1);
  egg.scale.setScalar(1.15); egg.position.set(0.75, -1.15, 3.4); egg.rotation.set(0.1, 0.2, -0.22);
  scene.add(egg);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0.2, 1.2, 18); camera.lookAt(0.2, 0.3, 0);
  renderer.render(scene, camera);
  document.title = 'done';
})().catch((e) => { document.title = `err ${e.message}`; console.error(e); });
