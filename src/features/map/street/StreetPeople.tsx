import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useRef } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import * as THREE from 'three';

import { SceneView, assertWebGL2, knownPhoneClass, lowPowerNow, withWebGL2Context } from '@/core/gl';
import { sendPictures } from '@/core/gl/sendPictures';
import { createRigFor, rigKeyOf, type CreatorAvatarRig } from '@/features/avatar';
import { avatarClip, clipPace, type AvatarCreatorConfig } from '@/features/avatar/public';

import { isDay, type SkyHour } from '../engine/sky';
import { gait } from '../engine/street';

/** The light of the houses' pictures on the people: the sky from above and below, the sun or a lamp from the front, a rim from behind (colour, strength), how bright all of it is. */
const LIGHTS = {
  day: { sky: '#eaf4ff', earth: '#b9a98c', soft: 1.5, key: ['#fff1d6', 2.5], rim: ['#d6e8ff', 0.9], bright: 1.08 },
  golden: { sky: '#fff0de', earth: '#b58f72', soft: 1.35, key: ['#ffd49a', 2.6], rim: ['#ffc7b0', 1.1], bright: 1.08 },
  evening: { sky: '#e6dcff', earth: '#5b4696', soft: 1.35, key: ['#fff0dc', 1.9], rim: ['#c9b8ff', 1.2], bright: 1.12 },
} as const;

export interface StreetGuest {
  id: string;
  config: AvatarCreatorConfig;
  /** Where they stand on the street, in points from its left end. */
  at: number;
}
export interface StreetScene {
  /** My avatar; null while it is not known, or when I have none. */
  mine: AvatarCreatorConfig | null;
  /** Where I stand in the view, points from its left edge. The street moves under me. */
  stand: number;
  /** The friend at the house I am at, when they are at home and have an avatar. */
  guest: StreetGuest | null;
  /** The view's width in points, and points a metre. */
  width: number;
  metre: number;
  /** Nothing moves by itself: the phone asks for less motion. */
  still: boolean;
  hour: SkyHour;
}
interface Props {
  scene: StreetScene;
  /** How far the street has moved, in points; written by its scroll view. */
  scroll: { current: number };
  /** The street is on the screen (not scrolled away). */
  seen: { current: boolean };
  style: StyleProp<ViewStyle>;
  /** Which of us are drawn now: the page shows a face for whoever is not. */
  onDrawn: (who: { mine: boolean; guest: string | null }) => void;
  onFailed: () => void;
}

/** Feet of the avatars above the lower edge of the view, metres. */
const FLOOR = 0.12;
/** Greeting before a friend goes on with their own movement, seconds. */
const GREETING = 2.6;

interface Person {
  key: string;
  config: AvatarCreatorConfig;
  rig: CreatorAvatarRig;
  shadow: THREE.Mesh;
  clip: string;
  yaw: number;
  since: number;
}

/**
 * The people on the street, in one see-through 3D view over the pictures of the houses: me, walking while the street moves, and the friend whose house I am at. Their
 * own avatars in their own clothes; a friend waves and then does what their avatar does on their profile. At most two are in memory. It exists only while the Home tab is in front.
 */
export function StreetPeople({ scene, scroll, seen, style, onDrawn, onFailed }: Props) {
  const want = useRef({ scene, onDrawn, onFailed });
  want.current = { scene, onDrawn, onFailed };
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => { stop.current?.(); stop.current = null; }, []);

  const start = useCallback((gl: ExpoWebGLRenderingContext) => {
    const size = () => ({ width: gl.drawingBufferWidth, height: Math.max(1, gl.drawingBufferHeight) });
    const canvas = ((gl as unknown as { canvas?: HTMLCanvasElement }).canvas ?? { ...size(), style: {}, addEventListener: () => {}, removeEventListener: () => {}, clientHeight: gl.drawingBufferHeight }) as HTMLCanvasElement;
    let renderer: THREE.WebGLRenderer;
    try {
      assertWebGL2(gl);
      renderer = withWebGL2Context(gl, () => new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: true, alpha: true }));
    } catch {
      want.current.onFailed();
      return;
    }
    renderer.setPixelRatio(1);
    renderer.setSize(size().width, size().height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setClearAlpha(0);
    const world = new THREE.Scene();
    const above = new THREE.HemisphereLight();
    const key = new THREE.DirectionalLight();
    const rim = new THREE.DirectionalLight();
    key.position.set(1.8, 2.4, 3);
    rim.position.set(-2.4, 2.2, -2);
    world.add(above, key, rim);
    let shone: SkyHour | null = null;
    const shine = (hour: SkyHour) => {
      if (hour === shone) return;
      shone = hour;
      const l = LIGHTS[!isDay(hour) ? 'evening' : hour === 'golden' ? 'golden' : 'day'];
      above.color.set(l.sky);
      above.groundColor.set(l.earth);
      above.intensity = l.soft;
      key.color.set(l.key[0]);
      key.intensity = l.key[1];
      rim.color.set(l.rim[0]);
      rim.intensity = l.rim[1];
      renderer.toneMappingExposure = l.bright;
    };
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
    const disc = new THREE.CircleGeometry(0.42, 28);
    const dark = new THREE.MeshBasicMaterial({ color: '#12062e', transparent: true, opacity: 0.38, depthWrite: false });
    // half the size of the clothes' pictures: the avatars are a thumb tall here
    const small = knownPhoneClass() !== 'strong';

    let alive = true;
    let raf = 0;
    let last = 0;
    let turn = 0;
    let moved = scroll.current;
    let speed = 0;
    let stand = want.current.scene.stand;
    let busy = false;
    let mine: Person | null = null;
    let guest: (Person & { id: string; at: number }) | null = null;
    const broken = new Set<string>();
    let told = '';

    const leave = (p: Person | null) => {
      if (!p) return;
      world.remove(p.rig.root, p.shadow);
      p.rig.dispose();
    };
    const dress = async (config: AvatarCreatorConfig): Promise<Person | null> => {
      const key = rigKeyOf(config);
      try {
        const rig = await createRigFor(config);
        if (!alive) { rig.dispose(); return null; }
        await sendPictures(renderer, rig.root, { go: () => alive, small: () => small });
        if (!alive) { rig.dispose(); return null; }
        const shadow = new THREE.Mesh(disc, dark);
        shadow.scale.y = 0.16;
        shadow.renderOrder = -1;
        world.add(rig.root, shadow);
        return { key, config, rig, shadow, clip: '', yaw: 0, since: 0 };
      } catch {
        broken.add(key);
        return null;
      }
    };
    /** One avatar at a time, mine first. */
    const fill = () => {
      const { scene: s } = want.current;
      if (busy) return;
      if (!s.mine && mine) { leave(mine); mine = null; }
      const needMine = s.mine && mine?.key !== rigKeyOf(s.mine) && !broken.has(rigKeyOf(s.mine)) ? s.mine : null;
      const g = s.guest;
      const needGuest = !needMine && g && !guest && Math.abs(speed) < s.width && !broken.has(rigKeyOf(g.config)) ? g : null;
      if (needMine) {
        busy = true;
        void dress(needMine).then((p) => { if (p) { leave(mine); mine = p; } }).finally(() => { busy = false; });
      } else if (needGuest) {
        busy = true;
        void dress(needGuest.config).then((p) => { if (p) guest = { ...p, id: needGuest.id, at: needGuest.at }; }).finally(() => { busy = false; });
      }
    };
    const pose = (p: Person, clip: string, x: number, yaw: number, dt: number, now: number, rate: number) => {
      if (clip !== p.clip) { p.rig.play(clip); p.clip = clip; }
      p.rig.pace(rate);
      p.yaw += (yaw - p.yaw) * (1 - Math.exp(-9 * dt));
      p.rig.applyLook(p.config);
      p.rig.update(dt, now / 1000);
      p.rig.root.position.set(x, 0, 0);
      p.rig.root.rotation.y = p.yaw;
      p.shadow.position.set(x, 0.02, -1.5);
    };

    const draw = (now: number) => {
      if (!alive) return;
      raf = requestAnimationFrame(draw);
      const walking = Math.abs(scroll.current - moved) > 0.2;
      if (!seen.current) { last = 0; moved = scroll.current; return; }
      // standing people need no more than thirty pictures a second, a phone that saves power never gets more
      if ((!walking || lowPowerNow()) && ++turn % 2) return;
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
      last = now;
      speed += ((scroll.current - moved) / dt - speed) * (1 - Math.exp(-14 * dt));
      moved = scroll.current;
      const s = want.current.scene;
      fill();
      shine(s.hour);
      const { width, height } = size();
      const metres = s.width / s.metre;
      camera.left = 0;
      camera.right = metres;
      camera.bottom = -FLOOR;
      camera.top = metres * (height / Math.max(1, width)) - FLOOR;
      camera.position.set(0, 0, 10);
      camera.updateProjectionMatrix();
      stand += (s.stand - stand) * (1 - Math.exp(-5 * dt));
      const g = gait(speed, s.metre);
      const near = !!s.guest && guest?.id === s.guest.id;
      if (mine) {
        if (s.mine) mine.config = s.mine;
        pose(mine, g.clip, stand / s.metre, g.side ? g.side * 1.35 : near ? 0.5 : 0, dt, now, g.side ? clipPace(g.clip, mine.rig.sex, Math.min(g.speed, 5.5), mine.rig.height()) : 1);
      }
      if (guest) {
        // who has left stays until the street has carried them out of sight
        if (s.guest?.id === guest.id) guest.at = s.guest.at;
        const x = guest.at - moved;
        const here = x > -s.metre && x < s.width + s.metre;
        guest.rig.root.visible = guest.shadow.visible = here;
        // gone home, or away while I stand there: not here any more
        if (here && (s.guest?.id === guest.id || Math.abs(speed) > 1)) {
          guest.since += dt;
          const clip = s.still ? 'Idle' : guest.since < GREETING ? 'Wave' : avatarClip(guest.config); // i18n-ignore: clip names
          pose(guest, clip, x / s.metre, -0.3, dt, now, 1);
        } else { leave(guest); guest = null; }
      }
      const drawn = `${mine ? 1 : 0}:${guest?.rig.root.visible ? guest.id : ''}`;
      if (drawn !== told) { told = drawn; want.current.onDrawn({ mine: !!mine, guest: guest?.rig.root.visible ? guest.id : null }); }
      renderer.setViewport(0, 0, width, height);
      renderer.render(world, camera);
      gl.endFrameEXP();
    };
    raf = requestAnimationFrame(draw);
    stop.current = () => {
      alive = false;
      cancelAnimationFrame(raf);
      leave(mine);
      leave(guest);
      disc.dispose();
      dark.dispose();
      renderer.dispose();
    };
  }, [scroll, seen]);

  return <SceneView pointerEvents="none" style={style} onContextCreate={start} msaaSamples={4} />;
}
