/**
 * Many 3D views draw only when something changes (a chess board, the map, a home). For a picture of the screen each has to draw once more, because what
 * lies on the screen cannot be read back: `holdScenes` asks here, such a view listens. Pure.
 */
let until = 0;
const wakes = new Set<() => void>();

/** A view that draws on demand draws while this is true. */
export const pictureAsked = (): boolean => Date.now() < until;
/** For a view whose loop sleeps: called when a picture is asked for. The answer stops listening. */
export function onPictureAsked(wake: () => void): () => void {
  wakes.add(wake);
  return () => void wakes.delete(wake);
}
export function askPictures(ms: number): void {
  until = Date.now() + ms;
  for (const wake of wakes) wake();
}
export function picturesTaken(): void {
  until = 0;
}
