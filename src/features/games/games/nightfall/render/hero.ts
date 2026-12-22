import * as THREE from 'three';

import type { GraphicsSettings } from '../client/settingsModel.ts';
import { applyPreset } from '../client/settingsModel.ts';
import type { MapDef } from '../engine/map.ts';
import type { RemoteView } from '../engine/netclient.ts';
import { HELD, PF } from '../engine/protocol.ts';
import type { WeaponId } from '../engine/weapons.ts';
import type { FrameInput } from './view.ts';
import { createNightfallView } from './view.ts';

/**
 * The menu's opening shot: the real street of the game in the rain, four soldiers waiting under the lamps, and a slow camera. It is the
 * same picture as a match, so everything it loads is already there when the match starts.
 */
export interface HeroScene {
  resize(w: number, h: number): void;
  render(dt: number): void;
  dispose(): void;
}

const P = Math.PI;
/** Who stands where (yaw 0 looks away from the camera). */
const CAST: { team: 'attackers' | 'defenders'; id: number; x: number; z: number; yaw: number; held: WeaponId; crouch?: number }[] = [
  { team: 'defenders', id: 1, x: -2.30, z: 41.6, yaw: P - 0.5, held: 'talon' },
  { team: 'defenders', id: 2, x: -1.00, z: 40.7, yaw: P + 0.35, held: 'hornet' },
  { team: 'attackers', id: 3, x: 0.25, z: 42, yaw: P + 0.6, held: 'volk' },
  { team: 'attackers', id: 4, x: 1.35, z: 40.2, yaw: P + 0.15, held: 'breacher', crouch: 1 },
];

export function createHero(renderer: THREE.WebGLRenderer, w: number, h: number, map: MapDef, gfx: GraphicsSettings): HeroScene {
  const g: GraphicsSettings = { ...applyPreset(gfx, 'medium'), dynamicLights: 2, particles: 0.45 };
  const view = createNightfallView(renderer, w, h, map, g);
  view.setBrightness(gfx.brightness);
  let time = 4;
  const eye = new THREE.Vector3();
  const players: FrameInput['players'] = CAST.map((c) => ({
    id: c.id,
    team: c.team,
    mate: false,
    view: { tick: 0, x: c.x, y: 0, z: c.z, yaw: c.yaw, pitch: 0, crouch: c.crouch ?? 0, flags: PF.ALIVE | PF.ON_GROUND, held: HELD.indexOf(c.held), hp: 100, vx: 0, vz: 0, stale: 0 } as RemoteView,
  }));
  return {
    resize(nw, nh) {
      view.resize(nw, nh);
    },
    render(dt) {
      time += dt;
      // A slow half circle at chest height, a little closer and further, like a camera on a rail.
      const a = Math.sin(time * 0.11) * 0.42 - 0.05;
      const r = 5.1 + Math.sin(time * 0.07 + 1) * 0.7;
      eye.set(-0.45 + Math.sin(a) * r, 1.18 + Math.sin(time * 0.09) * 0.16, 41 + Math.cos(a) * r);
      players.forEach((p, i) => {
        // They look around a little.
        p.view.yaw = (CAST[i]?.yaw ?? 0) + Math.sin(time * 0.35 + i * 2.1) * 0.16;
        p.view.pitch = Math.sin(time * 0.27 + i) * 0.05 - 0.05;
      });
      const narrow = view.camera.aspect < 1.2;
      view.render({
        dt,
        time,
        eye,
        yaw: a,
        pitch: narrow ? -0.12 : -0.05,
        kickPitch: 0,
        kickYaw: 0,
        roll: 0,
        fov: narrow ? 47 : 38,
        players,
        held: null,
        speed: 0,
        onGround: true,
        crouch: 0,
        aim: 0,
        reload: -1,
        lookDX: 0,
        lookDY: 0,
        firstPerson: false,
        bomb: [5, 0, 0, 0, -1],
        grenades: [],
        items: [],
        bombBlink: 0,
        team: 'defenders',
        hurt: 0,
        dirX: 0,
        dirY: 0,
        low: 0,
        kill: 0,
        white: 0,
      });
    },
    dispose() {
      view.dispose();
    },
  };
}
