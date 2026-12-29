import { useMemo, useRef } from 'react';

import type { AvatarCreatorConfig } from '@/features/avatar/public';
import type { CrewMember, PlaceContext } from '@/features/world';

import { createDoorman, type Doorman, type Post } from '../engine/clubStaff';
import { arrivals } from '../engine/venueStaff';

import { guestsOf } from './useBarista';

/** Somebody at the entrance who welcomes everybody by name (the cinema's ticket desk, the wedding's host): the club's doorman with another place, look and words.
 * A person is greeted once, when they have come within `reach` metres and the greeter is drawn: not through a wall. */
export function useGreeter(c: PlaceContext, on: boolean, who: { id: string; look: AvatarCreatorConfig; post: Post; reach: number; title: string; hello: (name: string) => string }): readonly CrewMember[] {
  const now = useRef({ c, who });
  now.current = { c, who };
  const door = useRef<Doorman | null>(null);
  const known = useRef(new Set<string>());
  const { id, look, post, reach, title } = who;
  return useMemo<readonly CrewMember[]>(() => (!on ? [] : [{
    id, avatar: look, x: post.x, z: post.z, rot: post.rot, animation: 'idle', title,
    live: (time, shown) => {
      door.current ??= createDoorman(post, false);
      if (!shown) return { x: post.x, z: post.z, rot: post.rot, clip: 'Staff_guard', speed: 0, things: [], say: null, look: null };
      const guests = guestsOf(now.current.c);
      for (const g of arrivals(post, reach, guests, known.current)) door.current.greet(g);
      const { hello, ...pose } = door.current.step(time, guests);
      const first = hello ? now.current.c.present.find((p) => p.userId === hello)?.displayName.split(' ')[0] : undefined;
      return { ...pose, things: [], say: first ? now.current.who.hello(first) : null };
    },
  }]), [on, id, look, post, reach, title]);
}
