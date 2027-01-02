import { useEffect, useRef, useState } from 'react';
import { usePanGesture } from 'react-native-gesture-handler';
import { useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

export interface Point { x: number; y: number }
/** Where a tile that was let go belongs: a place on the rack, out of the hand to the place for thrown tiles, or back home. */
export type Landing = { to: 'place'; at: Point; put: () => void } | { to: 'thrown'; at: Point; put: () => void } | { to: 'home' };

const SLIDE_MS = 130;
/** A tile that was put down has its new place by now; a thrown one waits for the server's answer. */
const PLACED_MS = 400;
const THROWN_MS = 2500;

/**
 * One tile under the finger. Where it stands is one value only (`x`, `y`: never the layout plus an offset), and a
 * tile that is let go moves from the finger straight to where it belongs. It must not be put back first and moved when the rack has changed: that shows it in its old
 * place for a picture or two (and for as long as the server needs when it is thrown).
 */
export function useCarry(home: Point, { onTap, land, track }: { onTap: () => void; land: (moved: Point) => Landing; /** Where the finger has it, and null when it is let go. */ track?: (moved: Point | null) => void }) {
  const still = useReducedMotion();
  const x = useSharedValue(home.x);
  const y = useSharedValue(home.y);
  /** 1: in the hand, a little larger. */
  const held = useSharedValue(0);
  const [lifted, setLifted] = useState(false);
  const live = useRef({ home, onTap, land, track, still });
  live.current = { home, onTap, land, track, still };
  const aim = useRef(home);
  const busy = useRef(false);
  const moved = useRef(false);
  const last = useRef<Point>({ x: 0, y: 0 });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const go = (to: Point) => {
    aim.current = to;
    const jump = live.current.still;
    x.value = jump ? to.x : withTiming(to.x, { duration: SLIDE_MS });
    y.value = jump ? to.y : withTiming(to.y, { duration: SLIDE_MS });
  };
  const forget = () => { for (const id of timers.current) clearTimeout(id); timers.current = []; };
  /** What it was aimed at did not come true (a refused move): back to where the rack has it. */
  const homeAfter = (ms: number) => timers.current.push(setTimeout(() => { busy.current = false; const h = live.current.home; if (aim.current.x !== h.x || aim.current.y !== h.y) go(h); }, ms));
  const landed = (ms: number) => timers.current.push(setTimeout(() => { setLifted(false); }, ms));

  // the rack has it somewhere else now (another tile was put in its place, Seri Diz, another size of the screen)
  useEffect(() => {
    if (busy.current && (aim.current.x !== home.x || aim.current.y !== home.y)) return;
    if (aim.current.x !== home.x || aim.current.y !== home.y) go(home);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `go` only touches refs and shared values
  }, [home.x, home.y]);
  useEffect(() => () => { for (const id of timers.current) clearTimeout(id); }, []);

  // One object for as long as the tile lives: with a new one at every drawing the phone is told the whole gesture again, for every tile of the rack.
  const [config] = useState(() => ({
    runOnJS: true,
    minDistance: 3,
    onBegin: () => { moved.current = false; last.current = { x: 0, y: 0 }; },
    onUpdate: (e: { translationX: number; translationY: number }) => {
      if (!moved.current) {
        moved.current = true;
        busy.current = true;
        forget();
        aim.current = live.current.home;
        held.value = 1;
        setLifted(true);
      }
      last.current = { x: e.translationX, y: e.translationY };
      x.value = aim.current.x + e.translationX;
      y.value = aim.current.y + e.translationY;
      live.current.track?.(last.current);
    },
    onFinalize: () => {
      const c = live.current;
      if (!moved.current) { c.onTap(); return; }
      moved.current = false;
      c.track?.(null);
      held.value = c.still ? 0 : withTiming(0, { duration: SLIDE_MS });
      const l = c.land(last.current);
      if (l.to === 'home') { go(c.home); homeAfter(0); landed(SLIDE_MS); return; }
      go(l.at);
      l.put();
      const thrown = l.to === 'thrown';
      homeAfter(thrown ? THROWN_MS : PLACED_MS);
      landed(thrown ? THROWN_MS + SLIDE_MS : SLIDE_MS);
    },
  }));
  const pan = usePanGesture(config);
  return { pan, x, y, held, lifted };
}
