import { useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '@/core/i18n';
import { normalizeCreatorConfig, type AvatarCreatorConfig } from '@/features/avatar/public';
import type { Acting, CrewMember, PlaceContext } from '@/features/world';

import { beatOf, type ClubNow } from '../engine/club';
import { CLUB_DECKS, createDoorman, createHouseDj, deckClip, DOORMAN_AT, inTime, type Doorman, type HouseDj } from '../engine/clubStaff';

import { guestsOf } from './useBarista';

const DJ: AvatarCreatorConfig = normalizeCreatorConfig({
  sex: 'male', top: 'male_top_grey_hoodie', bottom: 'male_bottom_black_jeans', shoes: 'male_shoes_white_sneakers', hair: 'male_hair_spiky',
});
const DOORMAN: AvatarCreatorConfig = normalizeCreatorConfig({
  sex: 'male', top: 'male_top_black_tuxedo', bottom: 'male_bottom_black_dress_trousers', shoes: 'male_shoes_black_oxfords', hair: 'male_hair_slicked',
});
/** This near to the middle of the decks one plays. */
const AT_DECKS = 0.55;
/** The house DJ says whose turn it is for this long (seconds). */
const HANDS_OVER = 4;
const STILL = { speed: 0, things: [], say: null, look: null };

/**
 * The house DJ and the person on the door of the club (docs/PLACES.md §11), and the movement of a player who has the decks. Drawn like the barista: by every phone for itself,
 * with the name of the job over the head, never counted as people.
 */
export function useClubStaff(c: PlaceContext, club: ClubNow | null, up: boolean): { crew: readonly CrewMember[]; acting: (who: { userId: string; x: number; z: number }, now: number) => Acting | null } {
  const t = useT();
  const now = useRef({ c, club, up, t });
  now.current = { c, club, up, t };
  const dj = useRef<HouseDj | null>(null);
  const door = useRef<Doorman | null>(null);
  const seen = useRef(false);
  const [visible, setVisible] = useState(false);
  const given = useRef<{ to: string; at: number } | null>(null);
  const beat = () => {
    const k = now.current.club;
    return k ? beatOf(k) : { bpm: 120, beatAt: 0 };
  };
  const first = (id: string) => now.current.c.present.find((p) => p.userId === id)?.displayName.split(' ')[0] ?? '';

  const here = c.present.map((p) => p.userId).join(' ');
  const known = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!visible) return;
    const ids = now.current.c.present.map((p) => p.userId);
    const before = known.current;
    known.current = new Set(ids);
    // me when I can see it, the others when they come in
    if (!before) return void door.current?.greet(now.current.c.me.userId);
    for (const id of ids) if (!before.has(id)) door.current?.greet(id);
  }, [here, visible]);

  const player = club?.dj?.id ?? null;
  useEffect(() => {
    if (player) given.current = { to: player, at: Date.now() / 1000 };
  }, [player]);

  const crew = useMemo<readonly CrewMember[]>(() => [
    {
      id: 'house-dj', avatar: DJ, x: CLUB_DECKS.x, z: CLUB_DECKS.z, rot: Math.PI, animation: 'idle', title: t('places.houseDj.title'),
      live: (time) => {
        const { club: k, up: hands, t: words } = now.current;
        const near = guestsOf(now.current.c).some((g) => Math.hypot(g.x - CLUB_DECKS.x, g.z - CLUB_DECKS.z) < 1);
        const taken = !!k?.dj || near;
        dj.current ??= createHouseDj(taken);
        const g = given.current;
        const says = g && k?.dj?.id === g.to && time - g.at < HANDS_OVER ? words('places.houseDj.yours', { name: first(g.to) }) : null;
        return { ...dj.current.step(time, taken, beat(), hands), things: [], say: says };
      },
    },
    {
      id: 'doorman', avatar: DOORMAN, ...DOORMAN_AT, rot: Math.PI, animation: 'idle', title: t('places.doorman.title'),
      live: (time, shown) => {
        door.current ??= createDoorman();
        if (shown && !seen.current) {
          seen.current = true;
          setVisible(true);
        }
        if (!shown) return { ...DOORMAN_AT, rot: Math.PI, clip: 'Staff_guard', ...STILL };
        const { hello, ...pose } = door.current.step(time, guestsOf(now.current.c));
        return { ...pose, things: [], say: hello ? now.current.t('places.doorman.hello', { name: first(hello) }) : null };
      },
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `live` reads what it needs when it is asked
  ], [t]);

  const acting = useRef((who: { userId: string; x: number; z: number }, ms: number): Acting | null => {
    const { club: k, up: hands } = now.current;
    if (!k || k.dj?.id !== who.userId || Math.hypot(who.x - CLUB_DECKS.x, who.z - CLUB_DECKS.z) > AT_DECKS) return null;
    const clip = deckClip(beatOf(k), ms, hands);
    return { clip, rot: Math.PI, at: inTime(clip, beatOf(k), ms) };
  });
  return { crew, acting: acting.current };
}
