/**
 * How long a still 3D view goes on drawing after it has taken another size, ms. The surface of the phone follows the view a moment later, on
 * Android only with the picture after the next one: a single picture drawn meanwhile has the new size on the old surface, lies shifted and cut on
 * the screen, and stays there until something moves again.
 */
export const SETTLE_MS = 320;
