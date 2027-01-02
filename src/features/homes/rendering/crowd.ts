import * as THREE from 'three';

import { sendPictures } from '@/core/gl/sendPictures';
import { createRigFor, rigKeyOf, rigKeyOfRig, type CreatorAvatarRig } from '@/features/avatar';
import { worldKit, type RenderPlayer } from '@/features/world';

import { clipPace, type AvatarCreatorConfig } from '../../avatar/public.ts';

import type { HomeRenderer } from './homeRenderer';
import { lightPerson, spotMaterial, type LitPerson } from './people';

const { avatarHeightM, chooseDetail, clipFor, defaultAvatarFor, sceneYaw, standInColors, standInGeometry } = worldKit;

/** A person further away than this for so long gives their model back. */
const KEEP_MS = 5000;
const HIP_ABOVE_SEAT = 0.1;
const SIT_EASE = 0.3;
/** Somebody lying: how high the back is above the mattress. */
const BACK = 0.13;

interface Person {
  figure: THREE.Mesh;
  figureLight: LitPerson;
  shadow: THREE.Mesh;
  rig: CreatorAvatarRig | null;
  rigLight: LitPerson | null;
  busy: boolean;
  failed: boolean;
  gone: boolean;
  clip: string;
  yaw: number;
  placed: boolean;
  wantedAt: number;
  sit: number;
  x: number;
  y: number;
  z: number;
  speed: number;
}

export interface CrowdFrame {
  players: readonly RenderPlayer[];
  avatars?: ReadonlyMap<string, AvatarCreatorConfig>;
  /** Height of the floor under a person (world coordinates). */
  heightAt(level: number, x: number, z: number): number;
  /** Number of the room there (scene coordinates). */
  roomAt(level: number, x: number, z: number): number;
  seats(level: number): readonly { id: string; x: number; z: number; y: number; pose: 'sit' | 'lie'; rot: number }[];
  /** Not drawn: the eyes one looks through. */
  hide?: string | null;
  detail: { count: number; range: number };
}

/** The people in a home: the app's own avatars, lit by the rooms they are in. */
export class Crowd {
  private readonly people = new Map<string, Person>();
  private building = false;
  private alive = true;
  private readonly spot = spotMaterial(new THREE.Color(0, 0, 0), 0.6);
  private readonly plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private readonly figure = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  private readonly home: HomeRenderer;

  constructor(home: HomeRenderer) {
    this.home = home;
  }

  /** Feet of everyone as drawn, for name tags and doors. */
  spots(): ReadonlyMap<string, { x: number; y: number; z: number }> {
    return this.people;
  }

  private free(p: Person): void {
    p.rig?.dispose();
    p.rig = null;
    p.rigLight = null;
  }

  private build(p: Person, config: AvatarCreatorConfig): void {
    this.building = true;
    p.busy = true;
    void createRigFor(config)
      .then(async (rig) => {
        const go = () => this.alive && !p.gone;
        // the light figure stands there until its pictures are on the chip: one with every picture, not a stop
        await sendPictures(this.home.renderer, rig.root, { go });
        if (!go()) return rig.dispose();
        this.free(p);
        p.rigLight = lightPerson(rig.root, this.home.uniforms, this.home.eightBit, this.home.quality);
        p.rig = rig;
        p.clip = '';
        rig.root.visible = false;
        this.home.guests.add(rig.root);
      })
      .catch(() => {
        p.failed = true; // this person keeps the light figure
      })
      .finally(() => {
        p.busy = false;
        this.building = false;
      });
  }

  update(f: CrowdFrame, now: number, dt: number): void {
    const me = f.players.find((p) => p.isSelf) ?? f.players[0];
    const far = new Map(f.players.map((p) => [p.userId, me ? Math.hypot(p.x - me.x, p.z - me.z) : 0]));
    const near = chooseDetail(far, f.detail.count, f.detail.range);
    const seen = new Set<string>();
    let next: { p: Person; config: AvatarCreatorConfig; d: number } | null = null;
    for (const pl of f.players) {
      seen.add(pl.userId);
      const config = f.avatars?.get(pl.userId) ?? defaultAvatarFor(pl.userId);
      const tall = avatarHeightM(config);
      let p = this.people.get(pl.userId);
      if (!p) {
        const figure = new THREE.Mesh(standInGeometry(tall, false, standInColors(config)), this.figure.clone());
        const shadow = new THREE.Mesh(this.plane, this.spot);
        shadow.renderOrder = 3;
        p = { figure, figureLight: lightPerson(figure, this.home.uniforms, this.home.eightBit, this.home.quality), shadow, rig: null, rigLight: null, busy: false, failed: false, gone: false, clip: '', yaw: 0, placed: false, wantedAt: 0, sit: 0, x: pl.x, y: 0, z: -pl.z, speed: 0 };
        this.people.set(pl.userId, p);
        this.home.guests.add(figure, shadow);
      }
      const level = pl.level ?? 0;
      const seat = pl.movement === 'sit' ? (f.seats(level).find((s) => s.id === pl.seatId) ?? nearest(f.seats(level), pl.x, pl.z)) : null;
      const ground = f.heightAt(level, pl.x, pl.z);
      const wanted = pl.isSelf || near.has(pl.userId);
      if (wanted) p.wantedAt = now;
      else if (p.rig && !p.busy && now - p.wantedAt > KEEP_MS) this.free(p);
      if (wanted && !p.busy && !p.failed && (!p.rig || rigKeyOfRig(p.rig) !== rigKeyOf(config))) {
        const d = pl.isSelf ? -1 : (far.get(pl.userId) ?? 99);
        if (!next || d < next.d) next = { p, config, d };
      }

      const yaw = sceneYaw(pl.rot);
      if (!p.placed) {
        p.yaw = yaw;
        p.y = ground;
      } else {
        const dy = ((((yaw - p.yaw + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
        p.yaw += dy * Math.min(1, dt * 11);
        p.y += (ground - p.y) * Math.min(1, dt * 14);
      }
      p.placed = true;
      if (dt > 0) p.speed += (Math.min(8, Math.hypot(pl.x - p.x, -pl.z - p.z) / dt) - p.speed) * Math.min(1, dt * 8);
      p.x = pl.x;
      p.z = -pl.z;
      p.sit = Math.min(1, Math.max(0, p.sit + (seat ? dt : -dt) / SIT_EASE));

      const hidden = f.hide === pl.userId;
      const room = f.roomAt(level, pl.x, -pl.z);
      p.shadow.visible = !hidden && seat?.pose !== 'lie';
      p.shadow.position.set(pl.x, p.y + 0.014, -pl.z);
      p.shadow.scale.setScalar(seat ? 1.15 : 0.95);
      p.figure.visible = !p.rig && !hidden;
      if (p.rigLight) p.rigLight.room.value = room;
      p.figureLight.room.value = room;
      const cushion = ground + (seat?.y ?? 0.45);
      if (p.figure.visible) {
        p.figure.geometry = standInGeometry(tall, !!seat && seat.pose === 'sit', standInColors(config));
        this.lay(p.figure, p, seat, cushion, tall, 0);
        if (seat?.pose === 'sit') p.figure.position.y = cushion;
      }
      if (!p.rig) continue;
      const rig = p.rig;
      rig.root.visible = !hidden;
      const clip = seat?.pose === 'lie' ? 'Idle' : clipFor(pl.movement, pl.animation); // i18n-ignore: clip name inside the GLB file
      if (clip !== p.clip) {
        rig.play(clip);
        p.clip = clip;
      }
      rig.pace(clipPace(clip, config.sex, p.speed, tall));
      rig.applyLook(config);
      rig.update(dt, now / 1000);
      this.lay(rig.root, p, seat, cushion, tall, 1);
      const hips = seat?.pose === 'sit' || (!seat && p.sit > 0) ? rig.hipsLocal() : null;
      if (hips && seat) {
        const fx = Math.sin(p.yaw);
        const fz = Math.cos(p.yaw);
        const k = p.sit;
        rig.root.position.x += (-fx * 0.03 - (hips.x * fz + hips.z * fx)) * k;
        rig.root.position.y += (cushion + HIP_ABOVE_SEAT - hips.y - rig.root.position.y) * k;
        rig.root.position.z += (-fz * 0.03 - (-hips.x * fx + hips.z * fz)) * k;
      }
    }
    if (!this.building && next) this.build(next.p, next.config);
    for (const [id, p] of this.people) {
      if (seen.has(id)) continue;
      p.gone = true;
      this.home.guests.remove(p.figure, p.shadow);
      (p.figure.material as THREE.Material).dispose();
      if (!p.busy) this.free(p);
      this.people.delete(id);
    }
  }

  /** Stands a person on the floor, or lays them down on a bed: on their back, the head at the pillow. */
  private lay(o: THREE.Object3D, p: Person, seat: { pose: 'sit' | 'lie' } | null, cushion: number, tall: number, full: number): void {
    const k = seat?.pose === 'lie' ? p.sit : 0;
    o.rotation.set(0, 0, 0);
    o.rotation.order = 'YXZ';
    o.rotation.y = p.yaw;
    o.rotation.x = (-Math.PI / 2) * k;
    const along = tall * 0.5 * k;
    o.position.set(p.x + Math.sin(p.yaw) * along, p.y + (cushion + BACK * full - p.y) * k, p.z + Math.cos(p.yaw) * along);
  }

  dispose(): void {
    this.alive = false;
    for (const p of this.people.values()) {
      p.gone = true;
      (p.figure.material as THREE.Material).dispose();
      this.free(p);
    }
    this.people.clear();
    this.plane.dispose();
    this.spot.dispose();
    this.figure.dispose();
  }
}

function nearest<T extends { x: number; z: number }>(list: readonly T[], x: number, z: number): T | null {
  let best: T | null = null;
  let d = 1;
  for (const s of list) {
    const e = Math.hypot(s.x - x, s.z - z);
    if (e < d) {
      d = e;
      best = s;
    }
  }
  return best;
}
