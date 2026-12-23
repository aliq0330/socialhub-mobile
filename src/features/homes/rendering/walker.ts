import { worldKit, type RenderPlayer } from '@/features/world';

import type { AvatarCreatorConfig } from '../../avatar/public.ts';
import { gatesOf, openNow } from '../engine/live.ts';
import { roomAt } from '../engine/plan.ts';
import type { HomeDoc, Id } from '../engine/types.ts';
import { walkOf, type HomeWalk } from '../engine/walk.ts';

import { Crowd } from './crowd';
import type { HomeRenderer } from './homeRenderer';
import { WalkCamera, type Eyes } from './walkCamera';

const { avatarHeightM, createPlayerState, defaultAvatarFor, pinchZoom, seatToOffer, sitAt, standUp, stepPlayer, tiltPitch, turnYaw } = worldKit;
type Player = ReturnType<typeof createPlayerState>;
const NOBODY = new Set<string>();

/** The owner walking through the plan being edited: the same steps, people and camera as in a visit, but nobody else is there and nothing is sent. */
export class Walker {
  walk: HomeWalk;
  me: Player;
  eyes: Eyes = 'behind';
  stick = { x: 0, y: 0, run: false };
  view = { yaw: 0, pitch: 0, zoom: 1 };
  private readonly crowd: Crowd;
  private readonly camera = new WalkCamera();
  private gates: ReturnType<typeof gatesOf>;
  private readonly avatars: Map<string, AvatarCreatorConfig>;

  constructor(home: HomeRenderer, doc: HomeDoc, userId: string, avatar: AvatarCreatorConfig | null, before?: Walker | null) {
    this.crowd = new Crowd(home);
    this.walk = walkOf(doc);
    this.gates = gatesOf(doc);
    this.avatars = new Map([[userId, avatar ?? defaultAvatarFor(userId)]]);
    this.me = createPlayerState(userId, this.walk.layouts[0]!.spawnPoints[0]!);
    this.view.yaw = this.me.rot;
    if (before) {
      // the picture was begun anew (another level of detail): the walk goes on where it was
      this.me = before.me;
      this.view = before.view;
      this.eyes = before.eyes;
      this.stick = before.stick;
    }
  }
  private get layout(): Parameters<typeof stepPlayer>[0] {
    return this.walk.layouts[this.me.level ?? 0]! as never;
  }
  get level(): number {
    return this.me.level ?? 0;
  }
  drag(dx: number, dy: number): void {
    this.view = { ...this.view, yaw: turnYaw(this.view.yaw, dx), pitch: tiltPitch(this.view.pitch, dy) };
  }
  pinch(ratio: number): void {
    this.view = { ...this.view, zoom: pinchZoom(this.view.zoom, ratio) };
  }
  get sitting(): boolean {
    return this.me.movement === 'sit';
  }
  seat(): { id: string; lie: boolean } | null {
    const id = seatToOffer(this.layout, this.me, NOBODY)?.id;
    return id ? { id, lie: this.layout.seats.find((s) => s.id === id)?.pose === 'lie' } : null;
  }
  sit(id: string): void {
    const r = sitAt(this.layout, this.me, id, NOBODY, null, 3);
    if (r.ok) this.me = r.state;
  }
  stand(): void {
    this.me = standUp(this.layout, this.me);
  }

  frame(home: HomeRenderer, state: Readonly<Record<Id, boolean>>, now: number, dt: number, wide: boolean, detail: { count: number; range: number }): void {
    const { yaw } = this.view;
    const { x, y, run } = this.stick;
    const input = { dx: x * Math.cos(yaw) - y * Math.sin(yaw), dz: -x * Math.sin(yaw) - y * Math.cos(yaw), run };
    let p = stepPlayer(this.layout, this.me, input, dt);
    const level = this.walk.levelAfter(p.level ?? 0, p.x, p.z);
    if (level !== (p.level ?? 0)) p = { ...p, level };
    this.me = p;
    home.setOpen(openNow(this.gates, state, [{ l: level, x: p.x, z: -p.z }]));
    const tall = avatarHeightM(this.avatars.get(p.userId)!);
    const drawn = this.crowd.spots().get(p.userId);
    const close = this.camera.update(home, { x: p.x, y: drawn?.y ?? this.walk.heightAt(level, p.x, p.z), z: -p.z }, tall * (this.sitting ? 0.72 : 0.94), this.view, this.eyes, wide, dt);
    const self: RenderPlayer = { ...p, animation: p.movement === 'idle' ? 'idle' : p.movement, reaction: null, isSelf: true, info: { userId: p.userId, displayName: '', username: '', avatarUrl: null, isHost: true, isModerator: false, muted: false } };
    this.crowd.update(
      { players: [self], avatars: this.avatars, heightAt: this.walk.heightAt, roomAt: (l, a, b) => roomAt(this.walk.plans[l], a, b)?.no ?? 0, seats: (l) => this.walk.layouts[l]?.seats ?? [], hide: close ? p.userId : null, detail },
      now,
      dt,
    );
  }
  dispose(): void {
    this.crowd.dispose();
  }
}
