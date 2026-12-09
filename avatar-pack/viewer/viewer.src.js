import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x15101f);
scene.fog = new THREE.Fog(0x15101f, 6, 14);
const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50);
camera.position.set(0, 1.1, 3.7);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.92, 0);
controls.enableDamping = true;
controls.minDistance = 0.6;
controls.maxDistance = 9;
controls.maxPolarAngle = Math.PI * 0.52;
scene.add(new THREE.HemisphereLight(0xcfc4ff, 0x2a1f3d, 1.0));
const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(2.5, 4, 3); scene.add(key);
const rim = new THREE.DirectionalLight(0x9b7bff, 1.6); rim.position.set(-3, 2.5, -3); scene.add(rim);
const floor = new THREE.Mesh(new THREE.CircleGeometry(1.4, 64), new THREE.MeshStandardMaterial({ color: 0x251a3a, roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2; scene.add(floor);
const ring = new THREE.Mesh(new THREE.RingGeometry(1.38, 1.4, 64), new THREE.MeshBasicMaterial({ color: 0x8b5cf6 }));
ring.rotation.x = -Math.PI / 2; ring.position.y = 0.002; scene.add(ring);

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas); resize();

const loader = new GLTFLoader();
const load = async (url) => {
  const t = await (await fetch(url + '.txt')).text();
  const bin = Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  return new Promise((res, rej) => loader.parse(bin.buffer, '', res, rej));
};

const state = { sex: 'male', cur: null, cache: {}, catalog: null, auto: true, blink: true, skel: false, wire: false, clip: 'Idle' };
const status = (t) => { $('#status').textContent = t; };

const PRESETS = {
  'Nötr': {},
  'Gülümseme': { mouthSmileLeft: 1, mouthSmileRight: 1, cheekSquintLeft: .8, cheekSquintRight: .8 },
  'Büyük gülümseme': { mouthSmileLeft: 1, mouthSmileRight: 1, jawOpen: .45, mouthStretchLeft: .5, mouthStretchRight: .5, cheekSquintLeft: 1, cheekSquintRight: 1 },
  'Üzgün': { mouthFrownLeft: 1, mouthFrownRight: 1, browInnerUp: 1, eyeSquintLeft: .3, eyeSquintRight: .3 },
  'Kızgın': { browDownLeft: 1, browDownRight: 1, eyeSquintLeft: .6, eyeSquintRight: .6, mouthFrownLeft: .6, mouthFrownRight: .6, noseSneerLeft: .5, noseSneerRight: .5 },
  'Şaşkın': { jawOpen: .7, eyeWideLeft: 1, eyeWideRight: 1, browInnerUp: 1, browOuterUpLeft: 1, browOuterUpRight: 1 },
  'Kaş kaldır': { browInnerUp: 1, browOuterUpLeft: 1, browOuterUpRight: 1 },
  'Göz kırp (sol)': { eyeBlinkLeft: 1, mouthSmileLeft: .3 },
  'Çene açık': { jawOpen: 1 },
  'Öpücük': { mouthPucker: 1 },
};

function bonesOf(root) { const m = {}; root.traverse((o) => { if (o.isBone) m[o.name] = o; }); return m; }
function skinned(root) { const a = []; root.traverse((o) => { if (o.isSkinnedMesh) a.push(o); }); return a; }
function triCount(m) { const g = m.geometry; return Math.round((g.index ? g.index.count : g.attributes.position.count) / 3); }

async function loadSex(sex) {
  if (state.cache[sex]) return state.cache[sex];
  const cat = state.catalog[sex];
  status('Yükleniyor: gövde…');
  const body = await load(`assets/${sex}/body.glb`);
  const anim = await load(`assets/${sex}/anim.glb`);
  const root = new THREE.Group(); root.add(body.scene);
  const bones = bonesOf(body.scene);
  const meshes = skinned(body.scene);
  const bodyMesh = meshes.find((m) => /Body/.test(m.name));
  const pieces = {};
  let i = 0;
  for (const it of cat) {
    status(`Yükleniyor: ${it.name} (${++i}/${cat.length})`);
    const g = await load(`assets/${sex}/pieces/${it.name}.glb`);
    for (const m of skinned(g.scene)) {
      const sk = m.skeleton;
      const nb = sk.bones.map((b) => bones[b.name]);
      if (nb.some((b) => !b)) { console.warn('missing bone mapping in', it.name); continue; }
      m.bind(new THREE.Skeleton(nb, sk.boneInverses), m.bindMatrix);
      m.parent && m.parent.remove(m);
      m.frustumCulled = false; m.visible = false; m.userData.item = it;
      body.scene.add(m); pieces[it.name] = m;
    }
  }
  meshes.forEach((m) => (m.frustumCulled = false));
  const helper = new THREE.SkeletonHelper(body.scene); helper.visible = false;
  const mixer = new THREE.AnimationMixer(body.scene);
  const clips = {}; anim.animations.forEach((c) => (clips[c.name] = c));
  const entry = { root, body: body.scene, bodyMesh, pieces, bones, helper, mixer, clips, cat, meshes, action: null };
  scene.add(root); scene.add(helper); root.visible = false; helper.visible = false;
  state.cache[sex] = entry; return entry;
}

const OUTFITS = {
  male: {
    'Günlük (konsept)': ['Tee_White', 'Jacket_Leather_Black', 'Pants_Cargo_Black', 'Sneakers_White', 'Hair_Wavy_Brown', 'Chain_Silver', 'Watch'],
    'Spor': ['Tee_White', 'Shorts_Khaki', 'Sneakers_White', 'Hair_Short_Black', 'Watch'],
    'Resmi (örnek)': ['Tee_White', 'Blazer_Navy', 'Jeans_Blue', 'Boots_Black', 'Hair_Short_Black', 'Watch'],
    'Hoodie': ['Hoodie_Grey', 'Jeans_Blue', 'Sneakers_White', 'Hair_Wavy_Brown'],
    'Çıplak gövde': [],
  },
  female: {
    'Günlük (konsept)': ['CropTop_Black', 'Jacket_Beige', 'Pants_Cargo_Black', 'Boots_Black', 'Hair_Bun_DarkBrown', 'Necklace_Silver', 'Earrings_Hoop_Gold'],
    'Etek': ['CropTop_Black', 'Skirt_Pleated_Black', 'Boots_Black', 'Hair_Bun_DarkBrown', 'Earrings_Hoop_Gold'],
    'Gelinlik': ['Gown_Wedding_White', 'Hair_Bun_DarkBrown', 'Necklace_Silver', 'Earrings_Hoop_Gold'],
    'Bluz + jean': ['Blouse_White', 'Jeans_Blue', 'Sneakers_White', 'Hair_Bun_DarkBrown'],
    'Çıplak gövde': [],
  },
};

function applyOutfit(names) {
  const e = state.cur;
  for (const [n, m] of Object.entries(e.pieces)) m.visible = names.includes(n);
  syncChips();
}
function syncChips() {
  const e = state.cur;
  document.querySelectorAll('#items .chip').forEach((b) => b.classList.toggle('on', e.pieces[b.dataset.n].visible));
}
function buildUI() {
  const e = state.cur;
  const pre = $('#presets'); pre.innerHTML = '';
  for (const [k, v] of Object.entries(OUTFITS[state.sex])) {
    const b = document.createElement('button'); b.className = 'chip'; b.textContent = k; b.onclick = () => applyOutfit(v); pre.appendChild(b);
  }
  const items = $('#items'); items.innerHTML = '';
  const cats = {};
  e.cat.forEach((it) => (cats[it.category] = cats[it.category] || []).push(it));
  const tr = { Casual: 'Günlük', Sport: 'Spor', Formal: 'Resmi', Wedding: 'Nikâh', Special: 'Özel', Hair: 'Saç', Accessories: 'Aksesuar' };
  for (const [c, arr] of Object.entries(cats)) {
    const h = document.createElement('div'); h.className = 'cat'; h.textContent = tr[c] || c; items.appendChild(h);
    arr.forEach((it) => {
      const b = document.createElement('button'); b.className = 'chip'; b.dataset.n = it.name; b.textContent = it.name.replace(/_/g, ' ');
      b.onclick = () => { const m = e.pieces[it.name]; m.visible = !m.visible; syncChips(); };
      items.appendChild(b);
    });
  }
  const an = $('#anims'); an.innerHTML = '';
  const trc = { T_Pose: 'T-Pose', A_Pose: 'A-Pose', Idle: 'Bekleme', Walking: 'Yürüme', Running: 'Koşma', Waving: 'El sallama', Dancing: 'Dans', Celebrating: 'Kutlama', Sitting: 'Oturma' };
  Object.keys(e.clips).forEach((k) => {
    const b = document.createElement('button'); b.className = 'chip'; b.dataset.k = k; b.textContent = trc[k] || k; b.onclick = () => play(k); an.appendChild(b);
  });
  const fp = $('#faces'); fp.innerHTML = '';
  Object.keys(PRESETS).forEach((k) => { const b = document.createElement('button'); b.className = 'chip'; b.textContent = k; b.onclick = () => setFace(PRESETS[k]); fp.appendChild(b); });
  const sl = $('#sliders'); sl.innerHTML = '';
  const dict = e.bodyMesh.morphTargetDictionary || {};
  Object.keys(dict).sort().forEach((k) => {
    const r = document.createElement('label'); r.className = 'sl'; r.innerHTML = `<span>${k}</span><input type="range" min="0" max="1" step="0.01" value="0" data-k="${k}">`;
    r.querySelector('input').oninput = (ev) => { face.target[k] = +ev.target.value; face.manual = true; };
    sl.appendChild(r);
  });
  const nm = Object.keys(dict).length;
  const tris = e.meshes.reduce((a, m) => a + triCount(m), 0) ;
  const bn = Object.keys(e.bones).length;
  $('#info').innerHTML = `<b>${state.sex === 'male' ? 'Erkek' : 'Kadın'}</b> · gövde ${triCount(e.bodyMesh).toLocaleString('tr')} üçgen · ${bn} kemik · ${nm} morph target · ${Object.keys(e.clips).length} klip`;
}

const face = { target: {}, cur: {}, manual: false };
function setFace(p) { face.target = { ...p }; face.manual = false; document.querySelectorAll('#sliders input').forEach((i) => (i.value = p[i.dataset.k] || 0)); }

function play(k) {
  const e = state.cur; const clip = e.clips[k]; if (!clip) return;
  const next = e.mixer.clipAction(clip);
  next.reset(); next.setLoop(clip.duration > 0.1 && !/Pose|Sitting/.test(k) ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); next.clampWhenFinished = true;
  next.play();
  if (e.action && e.action !== next) e.action.crossFadeTo(next, 0.25, false);
  e.action = next; state.clip = k;
  document.querySelectorAll('#anims .chip').forEach((b) => b.classList.toggle('on', b.dataset.k === k));
}

async function show(sex) {
  state.sex = sex;
  document.querySelectorAll('.sex button').forEach((b) => b.classList.toggle('on', b.dataset.s === sex));
  if (state.cur) { state.cur.root.visible = false; state.cur.helper.visible = false; }
  const e = await loadSex(sex);
  state.cur = e; e.root.visible = true; e.helper.visible = state.skel;
  buildUI(); applyOutfit(OUTFITS[sex]['Günlük (konsept)']);
  play(state.clip in e.clips ? state.clip : 'Idle');
  applyWire(); status('Hazır · sürükle: döndür · iki parmak: yakınlaştır');
}
function applyWire() { const e = state.cur; if (!e) return; const set = (m) => [].concat(m.material).forEach((x) => (x.wireframe = state.wire)); e.meshes.forEach(set); Object.values(e.pieces).forEach(set); }

$('#sexM').onclick = () => show('male'); $('#sexF').onclick = () => show('female');
$('#tAuto').onclick = (ev) => { state.auto = !state.auto; ev.target.classList.toggle('on', state.auto); };
$('#tSkel').onclick = (ev) => { state.skel = !state.skel; ev.target.classList.toggle('on', state.skel); if (state.cur) state.cur.helper.visible = state.skel; };
$('#tWire').onclick = (ev) => { state.wire = !state.wire; ev.target.classList.toggle('on', state.wire); applyWire(); };
$('#tBlink').onclick = (ev) => { state.blink = !state.blink; ev.target.classList.toggle('on', state.blink); };
document.querySelectorAll('.tab').forEach((t) => (t.onclick = () => {
  document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('on', x === t));
  document.querySelectorAll('.pane').forEach((p) => (p.hidden = p.id !== t.dataset.p));
}));
$('#zoomHead').onclick = () => { controls.target.set(0, state.sex === 'male' ? 1.66 : 1.57, 0); camera.position.set(0, state.sex === 'male' ? 1.68 : 1.6, 1.0); };
$('#zoomBody').onclick = () => { controls.target.set(0, 0.92, 0); camera.position.set(0, 1.1, 3.7); };

const clock = new THREE.Clock(); let nextBlink = 2, blinkT = -1;
function tick() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  const e = state.cur;
  if (e) {
    e.mixer.update(dt);
    if (state.auto) e.root.rotation.y += dt * 0.35;
    const dict = e.bodyMesh.morphTargetDictionary || {}, inf = e.bodyMesh.morphTargetInfluences;
    const tgt = { ...face.target };
    if (state.blink && !face.manual) {
      if (t > nextBlink) { blinkT = t; nextBlink = t + 2 + Math.random() * 3; }
      if (blinkT > 0) { const p = (t - blinkT) / 0.16; if (p < 1) { const v = Math.sin(p * Math.PI); tgt.eyeBlinkLeft = Math.max(tgt.eyeBlinkLeft || 0, v); tgt.eyeBlinkRight = Math.max(tgt.eyeBlinkRight || 0, v); } }
    }
    for (const k in dict) { const c = face.cur[k] || 0, g = tgt[k] || 0; const n = c + (g - c) * Math.min(1, dt * 14); face.cur[k] = n; inf[dict[k]] = n; }
    // mirror morphs onto nothing else (garments have none)
  }
  controls.update(); renderer.render(scene, camera); requestAnimationFrame(tick);
}
(async () => {
  try {
    state.catalog = await (await fetch('assets/catalog.json')).json();
    await show('male'); tick();
  } catch (err) { status('Hata: ' + err.message); console.error(err); }
})();
window.__sh = { state, THREE, scene, camera, renderer, show, play, applyOutfit, setFace };
