import { useEffect, useMemo, useRef, useState } from 'react';

import type { AvatarCreatorConfig } from '@/features/avatar/public';
import type { CrewMember, PlaceContext } from '@/features/world';

import { createDoorman, type Doorman, type Post } from '../engine/clubStaff';

import { guestsOf } from './useBarista';

/** Somebody at the entrance who welcomes everybody by name (the cinema's ticket desk, the wedding's host): the club's doorman with another place, look and words. */
export function useGreeter(c: PlaceContext, on: boolean, who: { id: string; look: AvatarCreatorConfig; post: Post; title: string; hello: (name: string) => string }): readonly CrewMember[] {
  const now = useRef({ c, who });
  now.current = { c, who };
  const door = useRef<Doorman | null>(null);
  const [visible, setVisible] = useState(false);
  const seen = useRef(false);
  const known = useRef<Set<string> | null>(null);
  const here = c.present.map((p) => p.userId).join(' ');
  useEffect(() => {
    if (!visible) return;
    const ids = now.current.c.present.map((p) => p.userId);
    const before = known.current;
    known.current = new Set(ids);
    // me when I can see it, the others when they come in
    if (!before) return void door.current?.greet(now.current.c.me.userId);
    for (const id of ids) if (!before.has(id)) door.current?.greet(id);
  }, [here, visible]);
  const { id, look, post, title } = who;
  return useMemo<readonly CrewMember[]>(() => (!on ? [] : [{
    id, avatar: look, x: post.x, z: post.z, rot: post.rot, animation: 'idle', title,
    live: (time, shown) => {
      door.current ??= createDoorman(post, false);
      if (shown && !seen.current) {
        seen.current = true;
        setVisible(true);
      }
      if (!shown) return { x: post.x, z: post.z, rot: post.rot, clip: 'Staff_guard', speed: 0, things: [], say: null, look: null };
      const { hello, ...pose } = door.current.step(time, guestsOf(now.current.c));
      const first = hello ? now.current.c.present.find((p) => p.userId === hello)?.displayName.split(' ')[0] : undefined;
      return { ...pose, things: [], say: first ? now.current.who.hello(first) : null };
    },
  }]), [on, id, look, post, title]);
}
