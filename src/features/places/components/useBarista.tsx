import { useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '@/core/i18n';
import { normalizeCreatorConfig, type AvatarCreatorConfig } from '@/features/avatar/public';
import { worldKit, type CrewMember, type PlaceContext } from '@/features/world';

import { AT_REST, createBarista, type Barista, type BaristaLine, type Guest, type Order } from '../engine/barista';
import { isTreat } from '../engine/treats';
import type { CafeEffect } from '../hooks/useCafeSound';

export const BARISTA = 'barista';
const LOOK: AvatarCreatorConfig = normalizeCreatorConfig({
  sex: 'male', top: 'male_top_blue_shirt', bottom: 'male_bottom_black_dress_trousers', shoes: 'male_shoes_brown_leather_shoes', hair: 'male_hair_black_crop',
});
/** Somebody alone in the café is offered a game after this long (seconds). */
const LONELY = 24;
/** Seconds until the first hello when the picture of the barista does not come (no 3D). */
const BLIND = 20;

interface Served extends Order {
  from: string;
}

/**
 * The café's barista in this room (docs/PLACES.md §10). The engine says what they do; here it gets the people of the room, the server's news about orders, and words in the
 * language of the phone. Drawn by the world like somebody present, but with the name of their job: nobody can take them for a player.
 */
export function useBarista(c: PlaceContext, on: boolean, sound: (s: CafeEffect) => void): { crew: readonly CrewMember[]; served: Served | null; lonely: boolean; answered: () => void } {
  const t = useT();
  const now = useRef({ c, t, sound });
  now.current = { c, t, sound };
  const [served, setServed] = useState<Served | null>(null);
  const [lonely, setLonely] = useState(false);
  const from = useRef(new Map<number, string>());
  const barista = useRef<Barista | null>(null);
  const seen = useRef(false);
  const shownOnce = useRef(false);
  const since = useRef(0);
  const alone = useRef(0);
  const asked = useRef(false);
  const layout = c.engine?.layout ?? null;
  const [visible, setVisible] = useState(false);

  const see = () => {
    seen.current = true;
    setVisible(true);
  };
  const guests = (): Guest[] => {
    const f = now.current.c.frame;
    if (!f) return [];
    return [f.self, ...f.others].filter((p) => !p.ghost).map((p) => ({ id: p.userId, x: p.x, z: p.z, sits: p.movement === 'sit', seatId: p.movement !== 'sit' ? null : (p.seatId ?? layout?.seats.find((s) => Math.hypot(s.x - p.x, s.z - p.z) < 0.4)?.id ?? null) }));
  };
  const say = (l: BaristaLine | null): string | null => {
    // the offer stands on its card with the two answers
    if (!l || l.say === 'offer') return null;
    const { c: room, t: words } = now.current;
    const name = 'to' in l ? (room.present.find((p) => p.userId === l.to)?.displayName.split(' ')[0] ?? '') : '';
    if (l.say === 'soon') return words('places.barista.soon', { item: words(`places.treat.items.${l.item}`) });
    return words(`places.barista.${l.say}`, { name });
  };

  useEffect(() => {
    if (!on || !layout) return undefined;
    barista.current = createBarista(
      { path: (a, b) => worldKit.findPath(layout, a, b), open: (x, z) => worldKit.isOpen(layout, x, z) },
      { served: (o) => setServed({ ...o, from: from.current.get(o.n) ?? o.to }), sound: (s) => now.current.sound(s) },
    );
    seen.current = false;
    shownOnce.current = false;
    since.current = 0;
    alone.current = 0;
    // somebody has to live through the seconds when nothing is drawn (a game lies over the room, no 3D on this phone)
    const id = setInterval(() => {
      since.current += 1;
      if (since.current > BLIND && !seen.current) see();
      const list = guests();
      if (seen.current) barista.current?.step(Date.now() / 1000, list);
      const quiet = seen.current && list.length === 1 && !now.current.c.covered && !now.current.c.ghost;
      alone.current = quiet ? alone.current + 1 : 0;
      if (alone.current >= LONELY && !asked.current && !barista.current?.busy) {
        asked.current = true;
        barista.current?.offer();
        setLonely(true);
      }
      if (list.length > 1) setLonely(false);
    }, 1000);
    return () => {
      clearInterval(id);
      barista.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one barista for each room
  }, [on, layout]);

  // who is here is greeted once: me when I can see it, the others when they come in
  const here = c.present.map((p) => p.userId).join(' ');
  const known = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!on || !visible) return;
    const ids = now.current.c.present.map((p) => p.userId);
    const me = now.current.c.me.userId;
    const before = known.current;
    known.current = new Set(ids);
    if (!before) return void barista.current?.greet(me);
    for (const id of ids) {
      if (before.has(id) || id === me) continue;
      now.current.sound('bell');
      barista.current?.greet(id);
    }
  }, [on, here, visible]);

  const { n, what, detail } = c.news;
  useEffect(() => {
    if (!on || what !== 'treat') return;
    const item = String(detail.item ?? '').replace('treat_', '');
    if (!isTreat(item)) return;
    from.current.set(n, String(detail.from ?? ''));
    barista.current?.order({ n, item, to: String(detail.to ?? '') });
    // the word of the barista for who ordered, who may be looking the other way
    if (detail.from === c.me.userId) c.toast(t('places.barista.soon', { item: t(`places.treat.items.${item}`) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each piece of news
  }, [n, on]);

  const crew = useMemo<readonly CrewMember[]>(() => {
    if (!on) return [];
    return [{
      id: BARISTA, avatar: LOOK, x: 0.62, z: 5.36, rot: Math.PI, animation: 'idle', title: t('places.barista.title'),
      live: (time, shown) => {
        // a slow phone: the scene came after the hello, which nobody saw
        if (shown && !shownOnce.current) {
          shownOnce.current = true;
          if (seen.current) barista.current?.greet(now.current.c.me.userId, true);
        }
        if (shown && !seen.current) see();
        const pose = seen.current ? barista.current?.step(time, guests()) : null;
        return pose ? { ...pose, say: say(pose.line) } : AT_REST;
      },
    }];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `live` reads what it needs when it is asked
  }, [on, t]);
  return { crew, served, lonely, answered: () => setLonely(false) };
}
