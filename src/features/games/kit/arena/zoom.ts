/**
 * How far the camera of a game stands, chosen with a slider in its settings (0..1, the middle is the game's own distance). The scene reads the number in
 * every picture, so a change is seen at once and nothing is built again.
 */
export const ZOOM = { near: 0.72, far: 1.45 } as const;
export const zoomFactor = (v: number): number => (v <= 0.5 ? ZOOM.near + (1 - ZOOM.near) * (Math.max(0, v) / 0.5) : 1 + (ZOOM.far - 1) * ((Math.min(1, v) - 0.5) / 0.5));

let now = 1;
export const setZoom = (v: number): void => { now = zoomFactor(v); };
/** Times the distance the game would take by itself. */
export const zoom = (): number => now;
