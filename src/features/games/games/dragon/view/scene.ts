import * as THREE from 'three';

import { isGone } from '../../../kit/arena/party';
import type { AvatarCreatorConfig } from '@/features/avatar/public';

import { zoom as farther } from '../../../kit/arena/zoom';
import type { Input } from '../../../kit/arena/types';
import type { PartyScene } from '../../../kit/arena/useParty';
import { putColor, putMatrix } from '../../../kit/stage/instances';
import { crewLooks } from '../../../kit/stage/crewLooks';
import { loadPicture, packed } from '../../../kit/stage/assets';
import { createConfetti } from '../../../kit/stage/confetti';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { createShadows, disposeScene, spotTexture } from '../../../kit/stage/studio';
import { together } from '../../../kit/stage/together';
import { NEST, NOTHING, TILES, floorOf, groundAt, nestEdge, nestMid, tileX, tileZ } from '../engine/course';
import { REST, TAIL, frontZ, marks, type Drake } from '../engine/drakes';
import type { MapId } from '../engine/maps';
import { FLAG, TIME, type Happened, type View } from '../engine/sim';
import { GLASSES, LAVAS, SIDE_COLORS, pick } from '../skins';

import { createCarried } from './carried';
import { buildCove } from './cove';
import { buildCrater } from './crater';
import { buildJungle } from './jungle';
import { createPeople, type Shown } from './people';
import type { Place, PlaceStyle } from './place';
import { buildTower } from './tower';

const HEAT = packed('dragon', 'heat.jpg');
/** Only the world that is played is built, and only its file is read. */
const BUILD: Readonly<Record<MapId, (rows: number, style: PlaceStyle, heat: THREE.Texture, quality: { detail: number }) => Promise<Place>>> = {
  dragon: buildCrater,
  kraken: buildCove,
  clock: buildTower,
  temple: buildJungle,
};

export interface DragonStyle {
  map: MapId; shake: boolean; motion: boolean; glass: string; dragon: string; lava: string; egg: string; kraken: string; owl: string; snake: string;
  crew: readonly AvatarCreatorConfig[]; mine: number; rows: number;
}
/** Told to the words around the picture in every picture: what happened, and where the heads are (x, y in shares of the picture, 1 = to be seen). */
export interface Moment { v: View; seat: number; running: boolean; fresh: Happened[]; tags: number[] }
export interface DragonScene extends StageScene {
  finale(order: readonly number[]): void;
  /** The camera turns back behind the player. */
  straighten(): void;
  /** Degrees by which the camera stands turned, for the arrow on the screen. */
  turned(): number;
}
export const TAGS = 8;
const DANCES = ['Celebrate', 'Hip_hop', 'Victory', 'Samba', 'Excited', 'Twist', 'K_pop', 'Ymca']; // i18n-ignore: clip names

export async function buildDragon(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: DragonStyle, on: { frame(dt: number, mine: Input): PartyScene<View> | null; input(): Input; moment(m: Moment): void }): Promise<DragonScene> {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const { rows, map } = style;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(56, 1, 0.35, 130);
  const heat = await loadPicture(HEAT, { color: false, repeat: 1 });
  const place = await BUILD[map](rows, { ...style, lava: pick(LAVAS, style.lava) }, heat, quality);
  const { way, guards, bridge } = place;
  renderer.toneMappingExposure = place.exposure;
  scene.background = new THREE.Color(place.sky);
  scene.add(place.group);
  // Lamps for who lives here; the place brings its own light.
  const { lamps } = place;
  const key = new THREE.DirectionalLight(lamps.key, lamps.bright);
  key.position.set(...lamps.from);
  const rim = new THREE.DirectionalLight(lamps.rim, lamps.edge);
  rim.position.set(3, -2, -7);
  scene.add(new THREE.HemisphereLight(lamps.above, lamps.below, lamps.soft), key, rim);
  const hot = pick(GLASSES, style.glass).hot;
  /** Somebody at home on the far island looks the other way: everything of the camera is turned round. */
  const twin = map === 'temple';
  const carried = createCarried(map, quality);
  if (carried) scene.add(carried.group);
  const people = createPeople(scene, crewLooks(style.crew, quality.detail), style.mine, quality, map === 'temple' ? SIDE_COLORS : null);
  const shadows = createShadows(TAGS + 2, 0.6);
  shadows.mesh.renderOrder = 2;
  scene.add(shadows.mesh);
  const spot = spotTexture(64, 1.5);

  const middle = nestMid(rows);
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  /* ------------------------------------------------ the tail's line, sparks, paper */
  const line = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: spot, color: place.line, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  line.renderOrder = 4; line.position.y = 0.05; line.scale.set(12, 1, 1.5);
  scene.add(line);
  const MANY = quality.detail < 1 ? 50 : 110;
  const sparks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: spot, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), MANY);
  sparks.frustumCulled = false;
  sparks.renderOrder = 7;
  const c = new THREE.Color();
  for (let i = 0; i < MANY; i += 1) putColor(sparks, i, c.set('#FFFFFF'));
  scene.add(sparks);
  const spark = Array.from({ length: MANY }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, span: 1, size: 0.1 }));
  let next = 0;
  let flying = 0;
  const burst = (n: number, x: number, y: number, z: number, power: number, size: number, tone: string) => {
    if (!style.motion) return;
    for (let i = 0; i < n; i += 1) { const a = Math.random() * 6.283; const h = Math.random(); Object.assign(spark[next]!, { x, y, z, vx: Math.cos(a) * h * power, vz: Math.sin(a) * h * power, vy: power * (0.35 + Math.random() * 0.8), life: 0.75, span: 0.75, size }); putColor(sparks, next, c.set(tone)); next = (next + 1) % MANY; }
    flying = 1;
  };
  const paper = createConfetti(['#FFD23F', '#FF7A2C', '#FF4D6A', '#FFF1D6', '#4CF0C8'], quality.detail < 1 ? 80 : 140);
  scene.add(paper.mesh);
  const o = new THREE.Object3D();
  const none = new THREE.Matrix4().makeScale(0, 0, 0);

  /* ------------------------------------------------ play */
  const seen = Array.from({ length: TAGS }, () => ({ x: 0, z: 0, y: 0, v: 0, lost: false, sunk: false, burnt: 0 }));
  const list: (Shown | null)[] = [];
  const tags: number[] = [];
  const light = new THREE.Color();
  let told = -1;
  let time = 0;
  let aspect = 1;
  let jolt = 0;
  let cut = true;
  let order: readonly number[] | null = null;
  let since = 0;
  let flash = 0;
  let turn = 0;
  let goal = 0;
  /** Where "forward" looks: 0 = to the far island, half a turn = home. A change of it takes the camera round; the stick keeps its sense until it is let go. */
  let base = 0;
  let sense = 0;
  let held: number | null = null;
  let arrived = false;
  let tilt = 0;
  let drag: { x: number; y: number; turn: number; tilt: number } | null = null;
  const eye = new THREE.Vector3(0, 6, 14);
  const aim = new THREE.Vector3(0, 0.5, -4);
  const wantEye = new THREE.Vector3();
  const wantAim = new THREE.Vector3();
  const shot = new THREE.Vector3();
  /** From where the camera looks at the player who falls. */
  const from = new THREE.Vector3();
  let fell = false;

  const spotAt = new THREE.Vector3();
  /** A burst at a place of the rules, `up` metres over the ground there. */
  const puff = (n: number, x: number, up: number, z: number, power: number, size: number, tone: string, floor = groundY(x, z)) => { way.point(spotAt.set(x, floor + up, z)); burst(n, spotAt.x, spotAt.y, spotAt.z, power, size, tone); };
  const groundY = (x: number, z: number): number => { const g = groundAt(x, z, rows, 0.4, map); return g === NOTHING ? way.lift(z) : floorOf(g, rows, map); };
  const happened = (e: Happened, v: View) => {
    const [, kind, seat, x, z, n] = e;
    const p = seen[seat];
    if (kind === 'crack') puff(5, p?.x ?? x, 0.1, p?.z ?? z, 1.4, 0.12, '#FFD27A');
    else if (kind === 'break') puff(8, tileX(x), 0, tileZ(x), 2.2, 0.16, map === 'kraken' ? '#BFE4F2' : hot);
    else if (kind === 'proven') puff(map === 'kraken' ? 3 : 6, x, 0.08, z, 1.2, 0.12, map === 'kraken' ? '#D8B88A' : hot);
    else if (kind === 'burnt') { if (p) p.burnt = map === 'dragon' ? 1 : 0; puff(16, x, 0.8, z, 2.6, 0.26, map === 'dragon' ? '#FFA040' : place.splash); if (style.shake && seat === v.me) jolt = 1; }
    else if (kind === 'hit' || kind === 'swept' || kind === 'clang') { puff(12, x, 0.9, z, 2, 0.2, '#FFF0C8'); if (style.shake && seat === v.me) jolt = 0.8; }
    else if (kind === 'arrive' || kind === 'ring' || kind === 'goal') { if (style.motion) { way.point(spotAt.set(x, groundY(x, z) + 1.6, z)); paper.burst(spotAt.x, spotAt.y, spotAt.z, 0.055, seat === v.me ? 5 : 3.4); } puff(14, x, 1.2, z, 3, 0.2, '#FFE08A'); }
    else if (kind === 'bank') puff(6 + n * 5, x, 0.9, z, 2.6, 0.16, '#FFD24A');
    else if (kind === 'gold' || kind === 'take' || kind === 'steal') puff(7, x, 1.1, z, 1.6, 0.13, '#FFE08A');
    else if (kind === 'landing') { puff(10, x, 0.1, z, 1.6, 0.14, '#FFE08A'); }
    else if (kind === 'sun') puff(16, x, 1.2, z, 2.6, 0.2, '#FFD24A');
    else if (kind === 'down' && seat === v.me) cut = true;
    else if (kind === 'renew') bridge.wave();
    else if (kind === 'blow' && style.shake) jolt = Math.max(jolt, 0.55);
    else if (kind === 'roar' && style.shake) jolt = Math.max(jolt, 0.35);
    else if (kind === 'land' && seat === v.me) puff(3, x, 0.06, z, 0.9, 0.1, '#FFC080');
  };

  await together(people.first, people.all);
  const body = new THREE.Vector3();
  const watched = new THREE.Vector3();
  return {
    scene, camera,
    resize(w, h) { aspect = w / Math.max(1, h); cut = true; },
    finale(l) { order = l; since = 0; if (style.motion) { way.point(spotAt.set(0, way.lift(middle) + 2.6, middle + 2)); paper.burst(spotAt.x, spotAt.y, spotAt.z, 0.07, 6); } },
    straighten() { goal = base; tilt = 0; },
    turned: () => Math.round(THREE.MathUtils.radToDeg(wrap(turn - base))),
    grab: {
      start(at) { drag = { x: at.x, y: at.y, turn: goal, tilt }; return true; },
      move(at) { if (!drag) return; goal = drag.turn - (at.x - drag.x) * (aspect < 1 ? 1.5 : 2.4); tilt = THREE.MathUtils.clamp(drag.tilt - (at.y - drag.y) * 0.9, -0.55, 0.7); },
      end() { drag = null; goal = wrap(goal); turn = goal + wrap(turn - goal); },
    },
    update(dt) {
      time += dt;
      since += dt;
      // the stick means what the player sees: forward is away from the camera
      const [ix, iz, buttons] = on.input();
      const push = Math.hypot(ix!, iz!);
      if (held !== null) { const a = Math.atan2(ix!, iz!); if (push < 25 || Math.abs(wrap(a - held)) > 0.9) held = null; }
      if (held === null) sense = turn;
      const [cs, sn] = [Math.cos(sense), Math.sin(sense)];
      const f = on.frame(dt, sense === 0 ? [ix!, iz!, buttons!] : [Math.round(ix! * cs + iz! * sn), Math.round(-ix! * sn + iz! * cs), buttons!]);
      turn += (goal - turn) * (1 - Math.exp(-dt * (Math.abs(goal - turn) > 1.2 ? 6 : 12)));
      if (Math.abs(goal - base) < 1e-3 && Math.abs(turn - base) < 2e-3) turn = base;
      const high = THREE.MathUtils.clamp((aspect - 0.6) / 1.1, 0, 1);
      if (!f) {
        people.update(dt, time, [], light, camera);
        guards.forEach((b, i) => b.update(dt, time, i === 0 ? IDLE : null, high, NOBODY));
        place.update(dt, time, 0, null); bridge.update(dt, time, '', () => 0);
        camera.position.set(Math.sin(time * 0.1) * 4, 6.0, 11); camera.lookAt(way.point(aim.set(0, 0.8 + way.lift(-12), -12))); eye.set(0, 6, 13); aim.set(0, 0.5, -14);
        return true;
      }
      const v = f.v;
      const over = order !== null;
      // the end is danced round the egg, the chest or the bell; in the temple round the altar of the side that has won
      const near = twin && v.team[0] >= v.team[1];
      const heart = near ? NEST.eggZ : middle;
      const facing = twin && !near ? -1 : 1;
      const fresh = told < 0 ? [] : v.ev.filter((e) => e[0] > told);
      told = Math.max(told, v.ev.at(-1)?.[0] ?? 0, 0);
      for (const e of fresh) happened(e, v);

      /* ---- the dragons, their fire, the red on the glass */
      let burning = 0;
      const live: { d: Drake; soon: number }[] = [];
      const lead0 = v.me >= 0 ? seen[v.me]! : (seen[v.order[0] ?? v.way.indexOf(Math.max(...v.way))] ?? seen[0]!);
      watched.set(lead0.x, lead0.y, lead0.z);
      guards.forEach((b, i) => {
        const d = over ? (i === 0 ? IDLE : null) : (v.drakes[i] ?? null);
        burning = Math.max(burning, b.update(dt, time, d, high, watched));
        const soon = d ? b.soon(d) : 0;
        if (d && soon > 0) live.push({ d, soon });
        const p = b.at;
        if (!!d && p.y < 90 && p.z < 6 && p.z > nestEdge(rows) - NEST.deep && Math.abs(p.x) < 6) { way.point(spotAt.copy(p)); shadows.set(TAGS + i, spotAt.x, way.lift(p.z) + 0.03, spotAt.z, 2.6); } else shadows.hide(TAGS + i);
      });
      flash += (burning - flash) * Math.min(1, dt * 9);
      const flicker = flash * (0.82 + Math.sin(time * 31) * 0.1 + Math.sin(time * 47) * 0.08);
      place.update(dt, time, flicker, v);
      bridge.update(dt, time, v.glass, (tile) => { let w = 0; for (const l of live) if (marks(l.d, tile)) w = Math.max(w, l.soon); return w; });
      const sweep = over ? undefined : v.drakes.find((d) => d.kind === TAIL && d.t > d.warn * 0.35);
      line.material.opacity = sweep ? 0.95 : 0;
      line.visible = !!sweep;
      if (sweep) { const z = frontZ(TAIL, Math.max(0, sweep.t - sweep.warn), rows); way.point(line.position.set(0, way.lift(z) + 0.06, z)); line.rotation.y = way.turn(z); }

      /* ---- people */
      place.tint(flicker, light);
      for (let i = 0; i < TAGS; i += 1) {
        const p = seen[i]!;
        const m = v.men[i];
        let at = f.at[i] ?? null;
        if (!m || i >= style.crew.length || isGone(v, i)) { list[i] = null; shadows.hide(i); continue; }
        const own = i === v.me && v.own ? v.own : null;
        let clip: string | undefined;
        if (over) {
          const rank = order!.indexOf(i);
          const a = rank < 3 ? [0, 0.62, -0.62][rank]! : (rank - 3 - (order!.length - 4) / 2) * 0.34;
          const r = rank < 3 ? 1.75 : 2.9;
          at = [Math.sin(a) * r * facing, heart + (Math.cos(a) * r + (rank === 0 ? 0.35 : 0)) * facing, a * 0.6 + (facing < 0 ? Math.PI : 0)];
          clip = rank < 3 ? DANCES[(i + rank) % DANCES.length] : rank % 2 ? 'Clap' : 'Idle'; // i18n-ignore: clip names
        } else if (v.ph === 'intro') clip = i % 3 === 1 ? 'Excited' : 'Idle'; // i18n-ignore: clip names
        if (!at) { list[i] = null; shadows.hide(i); continue; }
        const [x, z, r] = at;
        const flags = m.f;
        const lost = !over && (own ? own.out > 0 : (flags & FLAG.out) !== 0);
        // the height glides between the steps of the game like the place does
        p.y = over ? way.lift(heart) : (at[3] ?? m.y);
        const moved = Math.hypot(x - p.x, z - p.z) / Math.max(dt, 1e-3);
        const quick = own && !over ? Math.hypot(own.vx, own.vz) : moved > 14 ? 0 : moved;
        p.v += (quick - p.v) * (1 - Math.exp(-dt * 12));
        p.lost = lost; p.x = x; p.z = z;
        p.burnt = lost ? p.burnt : Math.max(0, p.burnt - dt * 2);
        const air = !over && !lost && (own ? own.m === 2 : m.m === 2);
        const show = p.y > place.deep - 0.8;
        // into the lava: where it goes under, when it goes under
        if (lost && !p.sunk && p.y < place.deep + 0.6) { p.sunk = true; way.point(spotAt.set(x, 0, z)); burst(18, spotAt.x, place.deep + 0.6, spotAt.z, map === 'dragon' ? 5.4 : 4.6, map === 'dragon' ? 0.8 : 0.5, place.splash); } else if (!lost) p.sunk = false;
        const flung = !over && ((own ? own.stun > 0 : (flags & FLAG.stun) !== 0) || (lost && p.burnt > 0.5));
        const push = !over && !lost && (own ? own.cp > TIME.pushAgain - 6 : (flags & FLAG.push) !== 0);
        const s = (list[i] ??= { x: 0, y: 0, z: 0, r: 0, speed: 0, air: false, lost: false, flung: false, push: false, burnt: 0, safe: false, full: false });
        way.point(body.set(x, p.y, z));
        Object.assign(s, { x: body.x, y: p.y, z: body.z, r: r + way.turn(z), speed: over || v.ph === 'intro' ? 0 : p.v, air, lost, flung, push, burnt: p.burnt, safe: !over && style.motion && v.ph === 'play' && (own ? own.safe > 0 : (flags & FLAG.safe) !== 0), clip, full: over || (i === v.me && (farther() < 0.86 || lost)) });
        if (!show) list[i] = null;
        const under = show && !lost ? groundAt(x, z, rows, undefined, map) : NOTHING;
        if (under !== NOTHING && (under < TILES || v.glass[under - TILES] !== '3')) { const g = floorOf(under, rows, map); shadows.set(i, body.x, g + 0.024, body.z, 0.4 * Math.max(0.5, 1 - Math.max(0, p.y - g) * 0.35)); } else shadows.hide(i);
      }
      people.update(dt, time, list, light, camera);
      carried?.update(dt, time, v, list, seen, over);

      /* ---- the camera */
      const tall = Math.max(0, Math.min(1, (1.25 - aspect) / 0.75));
      let zoom = 50 + tall * 13;
      let speed = 9;
      const me = v.me >= 0 && seen[v.me] && v.men[v.me] ? seen[v.me]! : null;
      // home is behind whoever carries gold, and the far island is home for half of the temple
      const load = v.me >= 0 ? Math.floor((v.men[v.me]?.f ?? 0) / FLAG.load) : 0;
      const want = twin ? (v.me >= 0 && v.me % 2 === 1 ? Math.PI : 0) : map === 'kraken' ? (load >= 3 || (load > 0 && (base !== 0 || (me?.z ?? 0) > nestEdge(rows) - 2.2)) ? Math.PI : 0) : 0;
      if (want !== base) {
        const [ax, az] = [ix!, iz!];
        if (arrived && Math.hypot(ax, az) >= 25) held = Math.atan2(ax, az);
        goal += want - base;
        if (!arrived) { turn = goal; sense = turn; }
        base = want;
      }
      arrived = true;
      if (over) {
        const a = Math.sin(since * 0.22) * 0.5;
        const up = way.lift(heart);
        wantAim.set(0, up + 1.0, heart + 1.2 * facing); wantEye.set(Math.sin(a) * (6.6 + tall * 1.6), up + 2.3, heart + (1.2 + Math.cos(a) * (6.6 + tall * 1.6)) * facing); speed = 2.4;
      } else if (v.ph === 'intro') {
        // from the egg back over the bridge to the own place
        const k = Math.min(1, (TIME.intro - v.t) / (TIME.intro * 0.82));
        const s = k * k * (3 - 2 * k);
        const back = base === 0 ? 1 : -1;
        const from_ = twin ? nestEdge(rows) / 2 : middle;
        const z = me?.z ?? 3;
        const up = (q: number) => way.lift(q);
        const [az, ez] = [THREE.MathUtils.lerp(from_, z - 3.4 * back, s), THREE.MathUtils.lerp(from_ + 7.5 * back, z + 6.4 * back, s)];
        wantAim.set(0, up(az) + 1 - s * 0.6, az); wantEye.set(Math.sin(s * Math.PI) * (map === 'clock' ? -3 : 5), up(ez) + 3.2 + Math.sin(s * Math.PI) * 4.2 + s * 1.2, ez); speed = 14;
        if (v.t > TIME.intro - 3) cut = true;
      } else {
        // a spectator follows who leads
        const lead = me ?? seen[v.order[0] ?? v.way.indexOf(Math.max(...v.way))] ?? seen[0]!;
        const size = farther();
        const reach = (6.0 + tall * 1.1) * size;
        const high = 3.7 * size + tall * 0.5 + tilt * 3.4;
        if (lead.lost) {
          // who falls is watched all the way down: the camera dives after them, close by and from the side, and stays above the lava
          const deep = Math.max(place.deep, lead.y);
          if (!fell) {
            fell = true;
            const [ox, oz] = [lead.x, lead.z - middle];
            const l = Math.hypot(ox, oz) || 1;
            // off the nest: from outside, away from its rock; between the glasses: along the gap, towards the middle
            if (lead.z < nestEdge(rows) + 0.2 && map !== 'clock') from.set(ox / l, 0, oz / l); else from.set(lead.x > 0.3 ? -1 : lead.x < -0.3 ? 1 : v.k % 2 ? 1 : -1, 0, 0.3);
          }
          const near = 2.5 + tall * 0.5;
          wantAim.set(lead.x, deep + 0.75, lead.z);
          wantEye.set(lead.x + from.x * near, Math.max(place.deep + 2.4, deep + 2.0), lead.z + from.z * near);
          if (from.z === 0.3) wantEye.z = THREE.MathUtils.clamp(wantEye.z, nestEdge(rows) + 0.5, -0.5);
          zoom = 46 + tall * 8;
          speed = 8;
        } else {
          fell = false;
          const level = way.lift(lead.z);
          const low = level + Math.max(0, lead.y - level) * 0.35;
          wantAim.set(lead.x * 0.86 - Math.sin(turn) * 2.7, 0.75 + low - tilt * 1.4, lead.z - Math.cos(turn) * 2.7);
          wantEye.set(lead.x * 0.86 + Math.sin(turn) * reach, high + low, lead.z + Math.cos(turn) * reach);
          // back at the start after a fall: a short ride, not a jump
          speed = eye.distanceTo(wantEye) > 7 ? 5 : 10;
        }
      }
      const k = cut || !style.motion ? 1 : 1 - Math.exp(-dt * speed);
      eye.lerp(wantEye, k); aim.lerp(wantAim, fell && !cut ? Math.max(k, 1 - Math.exp(-dt * 11)) : k);
      camera.fov = cut ? zoom : camera.fov + (zoom - camera.fov) * (1 - Math.exp(-dt * 6));
      cut = false;
      jolt = Math.max(0, jolt - dt * 2.4);
      const j = jolt * jolt * 0.13;
      way.point(camera.position.copy(eye)).add(shot.set((Math.random() - 0.5) * j, (Math.random() - 0.5) * j, 0));
      camera.lookAt(way.point(shot.copy(aim)));
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      /* ---- sparks and paper */
      if (flying > 0) {
        let left = 0;
        spark.forEach((q, i) => {
          if (q.life <= 0) { putMatrix(sparks, i, none); return; }
          left += 1; q.life -= dt; q.vy -= 6 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
          o.position.set(q.x, q.y, q.z); o.quaternion.copy(camera.quaternion); o.scale.setScalar(Math.max(0, q.life / q.span) * q.size * 1.6); o.updateMatrix(); putMatrix(sparks, i, o.matrix);
        });
        flying = left;
      }
      sparks.visible = flying > 0;
      paper.step(dt, 5);

      for (let i = 0; i < TAGS; i += 1) {
        const s = list[i];
        const p = seen[i]!;
        const t = i * 3;
        tags[t + 2] = 0;
        if (!s || p.lost || i === v.me || v.ph === 'intro' || over) continue;
        shot.set(s.x, s.y + 2.05, s.z).project(camera);
        if (shot.z > 1 || Math.abs(shot.x) > 1 || Math.abs(shot.y) > 1 || camera.position.distanceTo(o.position.set(s.x, s.y, s.z)) > 26) continue;
        tags[t] = shot.x * 0.5 + 0.5; tags[t + 1] = 0.5 - shot.y * 0.5; tags[t + 2] = 1;
      }
      on.moment({ v, seat: f.seat, running: f.running, fresh, tags: tags.slice() });
      return true;
    },
    lighten() { for (const o of place.spare) o.visible = false; },
    dispose() { people.dispose(); carried?.dispose(); place.dispose(); shadows.dispose(); spot.dispose(); disposeScene(scene); },
  };
}
const IDLE: Drake = { kind: REST, a: 0, side: 1, t: 60, warn: 48 };
const NOBODY = new THREE.Vector3(0, 0, 3);
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
