/**
 * How far the camera of a game stands, chosen in its settings (0..1, the middle is the game's own distance). A game with a camera behind a figure reads `zoom()`
 * in every picture and moves its camera; for every other 3D game the stage changes the lens (`lens()`), so all of them have the setting. A change is seen at once
 * and nothing is built again.
 */
export const ZOOM = { near: 0.72, far: 1.45 } as const;
/** A lens shows the whole room, not one figure: less of it is enough. */
export const LENS = { near: 0.84, far: 1.25 } as const;
export const zoomFactor = (v: number, range: { near: number; far: number } = ZOOM): number => (v <= 0.5 ? range.near + (1 - range.near) * (Math.max(0, v) / 0.5) : 1 + (range.far - 1) * ((Math.min(1, v) - 0.5) / 0.5));

let [walks, glass] = [1, 1];
let lensOnly = false;
/** `own`: the game moves its camera itself. */
export const setZoom = (v: number, own = true): void => { walks = own ? zoomFactor(v) : 1; glass = zoomFactor(v, LENS); lensOnly = !own; };
/** Times the distance the game would take by itself. */
export const zoom = (): number => walks;
/** Times the width of the picture; `always` for a view of the game whose camera does not read `zoom()` (the waiting room). */
export const lens = (always = false): number => (always || lensOnly ? glass : 1);
