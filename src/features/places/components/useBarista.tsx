import { useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '@/core/i18n';
import { normalizeCreatorConfig, type AvatarCreatorConfig } from '@/features/avatar/public';
import { worldKit, type CrewMember, type PlaceContext } from '@/features/world';

import { atRest, CAFE_COUNTER, createBarista, type Barista, type BaristaLine, type Counter, type CounterSound, type Guest, type Order } from '../engine/barista';
import { CLUB_COUNTER } from '../engine/clubStaff';
import { ARCADE_COUNTER, CINEMA_COUNTER } from '../engine/venueStaff';
import { isTreat } from '../engine/treats';

/** Who stands behind the counter of which venue. */
interface Job {
  id: string;
  look: AvatarCreatorConfig;
  counter: Counter;
  /** Their words: `places.<words>.hello`, ... */
  words: 'barista' | 'bartender' | 'arcadeBar' | 'cinemaBar';
  /** Greets everybody who comes in, with the bell of the door; or only who comes this near to the counter for the first time (somebody else is on the door). */
  near: number | null;
  /** Offers a game to somebody who is alone. */
  offers: boolean;
}
export const BARISTA = 'barista';
export const CAFE_JOB: Job = {
  id: BARISTA, words: 'barista', counter: CAFE_COUNTER, near: null, offers: true,
  look: normalizeCreatorConfig({ sex: 'male', top: 'male_top_blue_shirt', bottom: 'male_bottom_black_dress_trousers', shoes: 'male_shoes_brown_leather_shoes', hair: 'male_hair_black_crop' }),
};
export const BARTENDER = 'bartender';
export const CLUB_JOB: Job = {
  id: BARTENDER, words: 'bartender', counter: CLUB_COUNTER, near: 3.4, offers: false,
  look: normalizeCreatorConfig({ sex: 'female', top: 'female_top_white_blouse', bottom: 'female_bottom_black_pencil_skirt', shoes: 'female_shoes_black_ballet_flats', hair: 'female_hair_ponytail' }),
};
export const ARCADE_JOB: Job = {
  id: 'arcade-bar', words: 'arcadeBar', counter: ARCADE_COUNTER, near: 4, offers: false,
  look: normalizeCreatorConfig({ sex: 'male', top: 'male_top_grey_hoodie', bottom: 'male_bottom_black_jeans', shoes: 'male_shoes_white_sneakers', hair: 'male_hair_black_crop' }),
};
export const CINEMA_JOB: Job = {
  id: 'cinema-bar', words: 'cinemaBar', counter: CINEMA_COUNTER, near: 3.6, offers: false,
  look: normalizeCreatorConfig({ sex: 'female', top: 'female_top_white_blouse', bottom: 'female_bottom_black_pencil_skirt', shoes: 'female_shoes_black_ballet_flats', hair: 'female_hair_low_bun' }),
};
/** Somebody alone in the café is offered a game after this long (seconds). */
const LONELY = 24;
/** Seconds until the first hello when the picture of the barista does not come (no 3D). */
const BLIND = 20;

interface Served extends Order {
  from: string;
}

/** Everybody of the room who can be served or greeted (spectators cannot). */
export function guestsOf(c: PlaceContext): Guest[] {
  const f = c.frame;
  const seats = c.engine?.layout.seats;
  if (!f) return [];
  return [f.self, ...f.others].filter((p) => !p.ghost).map((p) => ({ id: p.userId, x: p.x, z: p.z, sits: p.movement === 'sit', seatId: p.movement !== 'sit' ? null : (p.seatId ?? seats?.find((s) => Math.hypot(s.x - p.x, s.z - p.z) < 0.4)?.id ?? null) }));
}

/**
 * Who works behind the counter of this room (docs/PLACES.md §10, §11). The engine says what they do; here it gets the people of the room, the server's news about orders, and words in the
 * language of the phone. Drawn by the world like somebody present, but with the name of their job: nobody can take them for a player.
 */
export function useBarista(c: PlaceContext, on: boolean, sound: (s: CounterSound | 'bell') => void, job: Job = CAFE_JOB): { crew: readonly CrewMember[]; served: Served | null; lonely: boolean; answered: () => void } {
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
  const guests = (): Guest[] => guestsOf(now.current.c);
  const say = (l: BaristaLine | null): string | null => {
    // the offer stands on its card with the two answers
    if (!l || l.say === 'offer') return null;
    const { c: room, t: words } = now.current;
    const name = 'to' in l ? (room.present.find((p) => p.userId === l.to)?.displayName.split(' ')[0] ?? '') : '';
    if (l.say === 'soon') return words(`places.${job.words}.soon`, { item: words(`places.treat.items.${l.item}`) });
    return words(`places.${job.words}.${l.say}`, { name });
  };

  useEffect(() => {
    if (!on || !layout) return undefined;
    barista.current = createBarista(
      { path: (a, b) => worldKit.findPath(layout, a, b), open: (x, z) => worldKit.isOpen(layout, x, z) },
      { served: (o) => setServed({ ...o, from: from.current.get(o.n) ?? o.to }), sound: (s) => now.current.sound(s) },
      job.counter,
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
      if (job.near !== null && seen.current) {
        // welcomed when they come to the counter for the first time
        const at = job.counter;
        for (const g of list) {
          const e = at.top({ ...g, sits: true });
          if (Math.hypot(g.x - e.x, g.z - e.z) < job.near) barista.current?.greet(g.id);
        }
      }
      const quiet = job.offers && seen.current && list.length === 1 && !now.current.c.covered && !now.current.c.ghost;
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
    if (!on || !visible || job.near !== null) return;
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
    if (detail.from === c.me.userId) c.toast(t(`places.${job.words}.soon`, { item: t(`places.treat.items.${item}`) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each piece of news
  }, [n, on]);

  const crew = useMemo<readonly CrewMember[]>(() => {
    if (!on) return [];
    return [{
      id: job.id, avatar: job.look, ...job.counter.start, rot: job.counter.rot, animation: 'idle', title: t(`places.${job.words}.title`),
      live: (time, shown) => {
        // a slow phone: the scene came after the hello, which nobody saw
        if (shown && !shownOnce.current) {
          shownOnce.current = true;
          if (seen.current && job.near === null) barista.current?.greet(now.current.c.me.userId, true);
        }
        if (shown && !seen.current) see();
        const pose = seen.current ? barista.current?.step(time, guests()) : null;
        return pose ? { ...pose, say: say(pose.line) } : atRest(job.counter);
      },
    }];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `live` reads what it needs when it is asked
  }, [on, t]);
  return { crew, served, lonely, answered: () => setLonely(false) };
}
