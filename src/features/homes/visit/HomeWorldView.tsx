import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';

import { worldKit, type WorldRendererProps } from '@/features/world';

import { HomeSurface } from '../components/HomeSurface';
import { gatesOf, musicAt, openNow, withState } from '../engine/live';
import { outsideFloor } from '../engine/ground';
import { opens } from '../engine/openings';
import { pick } from '../engine/pick';
import { PIECES, isOn } from '../engine/catalog';
import { roomAt } from '../engine/plan';
import { Crowd } from '../rendering/crowd';
import type { HomeRenderer, HomeView } from '../rendering/homeRenderer';
import { WalkCamera } from '../rendering/walkCamera';
import { useSettingsStore } from '@/store/settingsStore';

import { PeopleTags, type PersonTag } from './PeopleTags';
import { useHomeMusic } from './useHomeMusic';
import { useVisitStore } from './visitStore';

const { arrangeTags, avatarHeightM, defaultAvatarFor, profileFor, tagAt } = worldKit;

const WHOLE: HomeView = { level: null, walls: 'up' };
const TAGS_MS = 120;
/** Things further away than this are not reached by a tap. */
const ARM = 9;

/** The 3D view of a home somebody walks through, in place of the venues' renderer: same people, same screen, another house. */
function HomeWorldViewBase(props: WorldRendererProps) {
  const ref = useRef(props);
  ref.current = props;
  const plan = useVisitStore((s) => s.doc);
  const walk = useVisitStore((s) => s.walk);
  const state = useVisitStore((s) => s.state);
  const doc = useMemo(() => plan && withState(plan, state), [plan, state]);
  const gates = useMemo(() => (plan ? gatesOf(plan) : []), [plan]);
  const live = useRef({ doc, walk, state, gates });
  live.current = { doc, walk, state, gates };
  const [tags, setTags] = useState<PersonTag[]>([]);
  const shown = useRef<PersonTag[]>([]);
  const parts = useRef<{ home: HomeRenderer; crowd: Crowd; camera: WalkCamera; tagsAt: number; key: string; lastYaw: string } | null>(null);
  const me = props.frame.self;
  useHomeMusic(doc && !props.paused ? musicAt(doc, state, me.level ?? 0, me.x, -me.z) : 0);

  const onReady = useCallback((home: HomeRenderer) => {
    parts.current = { home, crowd: new Crowd(home), camera: new WalkCamera(), tagsAt: 0, key: '', lastYaw: '' };
  }, []);
  const onGone = useCallback(() => {
    parts.current?.crowd.dispose();
    parts.current = null;
  }, []);

  const onFrame = useCallback((home: HomeRenderer, now: number, dt: number): boolean => {
    const p = ref.current;
    const { walk: w, state: st, gates: gs } = live.current;
    const k = parts.current;
    if (!w || !k) return false;
    const players = [p.frame.self, ...p.frame.others];
    home.setOpen(openNow(gs, st, players.map((q) => ({ l: q.level ?? 0, x: q.x, z: -q.z }))));
    const eyes = useVisitStore.getState().eyes;
    const profile = profileFor(useSettingsStore.getState().graphicsQuality, 'medium');
    const self = p.frame.self;
    const heads = k.crowd.spots();
    const mine = heads.get(self.userId);
    const tall = avatarHeightM(p.avatars?.get(self.userId) ?? defaultAvatarFor(self.userId));
    const eye = tall * (self.movement === 'sit' ? 0.72 : 0.94);
    const floor = w.heightAt(self.level ?? 0, self.x, self.z);
    // the camera rides on the person as drawn: steps of a stair are smoothed there
    const close = k.camera.update(home, { x: self.x, y: mine?.y ?? floor, z: -self.z }, eye, p.camera, eyes, p.width > p.height, dt);
    k.crowd.update(
      {
        players,
        avatars: p.avatars,
        heightAt: (l, x, z) => w.heightAt(l, x, z),
        roomAt: (l, x, z) => roomAt(w.plans[l], x, z)?.no ?? 0,
        seats: (l) => w.layouts[l]?.seats ?? [],
        hide: close ? self.userId : null,
        detail: { count: profile.fullDetailCount, range: 16 },
      },
      now,
      dt,
    );
    if (now - k.tagsAt > TAGS_MS) {
      k.tagsAt = now;
      const next: PersonTag[] = [];
      const at = new THREE.Vector3();
      const dir = new THREE.Vector3();
      for (const q of players) {
        const s = heads.get(q.userId);
        const isSelf = q.userId === self.userId;
        if (!s || (isSelf && close)) continue;
        const high = avatarHeightM(p.avatars?.get(q.userId) ?? defaultAvatarFor(q.userId)) * (q.movement === 'sit' ? 0.8 : 1);
        at.set(s.x, s.y + high + 0.25, s.z);
        const far = at.distanceTo(home.camera.position);
        if (far > 24) continue;
        dir.copy(at).sub(home.camera.position).normalize();
        if (!isSelf && home.clear(home.camera.position, dir, far) < far - 0.5) continue;
        at.project(home.camera);
        if (at.z > 1 || at.z < -1 || Math.abs(at.x) > 1.2 || Math.abs(at.y) > 1.2) continue;
        next.push({ id: q.userId, x: (at.x * 0.5 + 0.5) * p.width, y: (0.5 - at.y * 0.5) * p.height, name: q.info.displayName, self: isSelf, far: isSelf ? 0 : far, reaction: q.reaction ?? null });
      }
      const list = arrangeTags(next, p.topEdge ?? 0);
      const key = list.map((l) => `${l.id}:${Math.round(l.x / 2)}:${Math.round(l.y / 2)}:${l.reaction ?? ''}`).join('|');
      if (key !== k.key) {
        k.key = key;
        shown.current = list;
        setTags(list);
      }
    }
    return true;
  }, []);

  // A tap: a name, a seat, or something to switch.
  useEffect(() => {
    const slot = props.tapRef;
    if (!slot) return undefined;
    slot.current = (x, y) => {
      const p = ref.current;
      const { doc: d, walk: w, state: st } = live.current;
      const who = tagAt(shown.current, x, y);
      if (who) return p.onSelectPlayer?.(who);
      const home = parts.current?.home;
      if (!d || !w || !home) return;
      const cam = home.camera;
      const ray = new THREE.Vector3((x / p.width) * 2 - 1, 1 - (y / p.height) * 2, 0.5).unproject(cam).sub(cam.position).normalize();
      const hit = pick(d, w.plans, [cam.position.x, cam.position.y, cam.position.z], [ray.x, ray.y, ray.z], { level: null, outside: (a, b) => outsideFloor(d, a, b) });
      if (!hit || !hit.id || hit.t > ARM + 3) return;
      const { turnOn, info } = useVisitStore.getState();
      if (hit.kind === 'item') {
        const item = d.items.find((i) => i.id === hit.id)!;
        const piece = PIECES[item.k]!;
        if (piece.act && info?.canUse) return void turnOn(item.id, !(st[item.id] ?? isOn(item)));
        const seats = (w.layouts[item.l]?.seats ?? []).filter((s) => s.id.startsWith(`${item.id}-`));
        const best = seats.sort((a, b) => Math.hypot(a.x - hit.x, -a.z - hit.z) - Math.hypot(b.x - hit.x, -b.z - hit.z))[0];
        if (best && item.l === (p.frame.self.level ?? 0)) p.onSelectSeat?.(best.id);
      } else if (hit.kind === 'opening' && info?.canUse) {
        const o = d.openings.find((q) => q.id === hit.id)!;
        if (opens(o)) void turnOn(o.id, !st[o.id]);
      }
    };
    return () => {
      slot.current = null;
    };
  }, [props.tapRef]);

  // a covered view gives its memory back: the editor on top needs it
  if (!doc || !walk || props.paused) return null;
  return (
    <HomeSurface doc={doc} plans={walk.plans as never} view={WHOLE} width={props.width} height={props.height} onReady={onReady} onGone={onGone} onFrame={onFrame}>
      <PeopleTags tags={tags} />
    </HomeSurface>
  );
}

export const HomeWorldView = memo(HomeWorldViewBase);
