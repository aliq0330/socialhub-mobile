/** Pulling a bottom sheet down by its grabber or title: when letting go closes it. Pure. */

/** A flick this fast (points per second) closes the sheet however short the way was. */
const FLICK = 500;
/** Nobody has to pull further than this, however high the sheet is. */
const FAR = 140;

/** `pulled`: how far down the finger has gone. `speed`: its vertical speed when it let go (down is positive). `height`: the sheet's own height. */
export function closesSheet(pulled: number, speed: number, height: number): boolean {
  if (pulled <= 0) return false;
  // on its way back up: the person changed their mind
  if (speed < -FLICK / 2) return false;
  return speed > FLICK || pulled > Math.min(FAR, height * 0.35);
}
