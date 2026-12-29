import * as THREE from 'three';

import { ease, over, soft } from './soft';

/**
 * Moves one body with clips (docs/ANIMATIONS.md, "Yumuşak hareket"). Three layers: the feet (standing, walking, running, dancing: shares of one that
 * glide into each other, walks and runs in step), the whole body (a jump, a fall) and the arms alone, over whatever the legs do.
 */
export interface Whole {
  /** Plays once and holds its last picture. */
  once?: boolean;
  /** Seconds into the clip to begin at, and its speed. */
  at?: number; rate?: number;
  /** Seconds until it is all that is seen, and how much of it (1). */
  fade?: number; share?: number;
}
export interface Mover {
  /** What the feet do: shares of one by clip name. */
  feet(goal: Readonly<Record<string, number>>, speed: number): void;
  /** The whole body; `null` gives it back to the feet within `fade` seconds. The same name again goes on. */
  body(name: string | null, o?: Whole): void;
  playing(): string | null;
  arms(name: string, o?: { at?: number; rate?: number; last?: number }): void;
  update(dt: number): void;
  dispose(): void;
}
const UPPER = /(Spine|Neck|Head|Shoulder|Arm|Hand)/;

/** The clips of a file for a body whose hips stand at `hips`: made on the man, "<name>.f" is the woman's own, "<name>.a" her own turn of the upper arms over a shared one. */
export function clipsFor(list: readonly THREE.AnimationClip[], from: number, hips: number, female: boolean): Map<string, THREE.AnimationClip> {
  const set = new Map<string, THREE.AnimationClip>();
  const ratio = from > 0 && hips > 0 ? hips / from : 1;
  for (const own of [false, true]) for (const c of list) {
    if (c.name.endsWith('.a') || c.name.endsWith('.f') !== own || (own && !female)) continue;
    const clip = c.clone();
    clip.name = own ? c.name.slice(0, -2) : c.name;
    for (const t of clip.tracks) if (/Hips\.position$/.test(t.name)) t.values = t.values.map((v) => v * ratio);
    set.set(clip.name, clip);
  }
  if (female) for (const arms of list) {
    const clip = arms.name.endsWith('.a') ? set.get(arms.name.slice(0, -2)) : undefined;
    if (clip) clip.tracks = clip.tracks.map((t) => arms.tracks.find((own) => own.name === t.name)?.clone() ?? t);
  }
  return set;
}

/** `pace`: metres a second of the clips that walk; they always begin with the same foot in front. */
export function createMover(root: THREE.Object3D, find: (name: string) => THREE.AnimationClip | null, pace: Readonly<Record<string, number>>, seed = 0): Mover {
  const mixer = new THREE.AnimationMixer(root);
  const acts = new Map<string, THREE.AnimationAction>();
  const action = (name: string, armsOnly = false): THREE.AnimationAction | null => {
    const key = armsOnly ? `${name}.arms` : name;
    let a = acts.get(key) ?? null;
    if (a) return a;
    const c = find(name);
    if (!c) return null;
    a = mixer.clipAction(armsOnly ? new THREE.AnimationClip(key, c.duration, c.tracks.filter((t) => UPPER.test(t.name))) : c);
    acts.set(key, a);
    return a;
  };
  const low = new Map<string, number>();
  const high = new Map<string, { a: THREE.AnimationAction; p: number; fade: number; share: number }>();
  let goal: Readonly<Record<string, number>> = {};
  let speed = 0;
  let step = (seed * 0.37) % 1;
  let now: string | null = null;
  let part: { a: THREE.AnimationAction; p: number; left: number } | null = null;
  return {
    feet(g, v) { goal = g; speed = v; },
    playing: () => now,
    body(name, o = {}) {
      if (name === now) return;
      const before = now ? high.get(now) : null;
      if (before && o.fade) before.fade = o.fade;
      now = name;
      if (!name) return;
      const a = action(name);
      if (!a) { now = null; return; }
      const old = high.get(name);
      a.reset(); a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, o.once ? 1 : Infinity); a.clampWhenFinished = true;
      a.time = o.at ?? 0; a.timeScale = o.rate ?? 1; a.play();
      high.set(name, { a, p: old?.p ?? 0, fade: o.fade ?? 0.16, share: o.share ?? 1 });
    },
    arms(name, o = {}) {
      const a = action(name, true);
      if (!a) return;
      if (part && part.a !== a) part.a.stop();
      a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.time = o.at ?? 0; a.timeScale = o.rate ?? 1; a.play();
      part = { a, p: part && part.a === a ? part.p : 0, left: o.last ?? (a.getClip().duration - a.time) / a.timeScale };
    },
    update(dt) {
      /* the whole body */
      let whole = 0;
      for (const [name, h] of high) {
        h.p = Math.max(0, Math.min(1, h.p + (name === now ? dt : -dt) / h.fade));
        if (h.p <= 0 && name !== now) { h.a.stop(); high.delete(name); continue; }
        whole += soft(h.p) * h.share;
      }
      const cut = whole > 1 ? 1 / whole : 1;
      for (const h of high.values()) h.a.setEffectiveWeight(Math.max(1e-4, soft(h.p) * h.share * cut));
      /* the feet */
      for (const n of Object.keys(goal)) {
        const a = goal[n]! > 0.004 && !low.has(n) ? action(n) : null;
        if (!a) continue;
        low.set(n, low.size === 0 ? 1 : 0);
        a.reset(); a.play();
        if (pace[n]) a.timeScale = 0; else a.time = (seed * 0.61) % a.getClip().duration;
      }
      let sum = 0;
      let stride = 0;
      let walks = 0;
      for (const [n, w] of low) {
        const next = ease(w, goal[n] ?? 0, 10, dt);
        const a = action(n);
        if (!a || (next < 0.006 && !(goal[n]! > 0.004))) { a?.stop(); low.delete(n); continue; }
        low.set(n, next);
        sum += next;
        if (pace[n]) { stride += next * pace[n]! * a.getClip().duration; walks += next; }
      }
      // one pair of legs: every walk and run stands at the same share of its step, however much of it is seen
      if (walks > 0) step = (step + dt * Math.max(0.55, Math.min(2.6, (speed * walks) / Math.max(0.1, stride)))) % 1;
      const rest = Math.max(1e-4, 1 - Math.min(1, whole));
      for (const [n, w] of low) {
        const a = action(n)!;
        if (pace[n]) a.time = step * a.getClip().duration;
        a.setEffectiveWeight((w / Math.max(1e-3, sum)) * rest);
      }
      /* the arms */
      if (part) {
        part.left -= dt;
        part.p = Math.max(0, Math.min(1, part.p + (part.left > 0.22 ? dt / 0.09 : -dt / 0.22)));
        if (part.p <= 0 && part.left <= 0.22) { part.a.stop(); part = null; } else part.a.setEffectiveWeight(Math.max(1e-4, over(soft(part.p))));
      }
      mixer.update(dt);
    },
    dispose() { mixer.stopAllAction(); mixer.uncacheRoot(root); },
  };
}

/**
 * Takes the edge off poses worked out in code: at every change of state the bones start from where they were seen last and arrive a moment later.
 * Call `change` when the state is another one and `settle` after the pose is made, before it is drawn.
 */
export class Softener {
  private readonly shown: THREE.Quaternion[];
  private readonly off: THREE.Quaternion[];
  private left = 0;
  private long = 1;
  private pending = false;
  private readonly bones: readonly THREE.Object3D[];
  constructor(bones: readonly THREE.Object3D[]) {
    this.bones = bones;
    this.shown = bones.map((b) => b.quaternion.clone());
    this.off = bones.map(() => new THREE.Quaternion());
  }
  change(seconds = 0.26): void { this.left = this.long = seconds; this.pending = true; }
  settle(dt: number): void {
    if (this.pending) {
      this.pending = false;
      this.bones.forEach((b, i) => { this.off[i]!.copy(this.shown[i]!).multiply(inv.copy(b.quaternion).invert()); });
    } else this.left = Math.max(0, this.left - dt);
    const k = soft(this.left / this.long);
    this.bones.forEach((b, i) => {
      if (k > 0) b.quaternion.premultiply(part.identity().slerp(this.off[i]!, k));
      this.shown[i]!.copy(b.quaternion);
    });
  }
}
const inv = new THREE.Quaternion();
const part = new THREE.Quaternion();
