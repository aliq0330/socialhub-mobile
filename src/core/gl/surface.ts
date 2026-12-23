/** The drawing surface of a 3D view of `width` x `height` points with `pixels` drawn per point (never more than the screen has): its size in whole points, stretched to the view, and in pixels. */
export function surfaceFor(width: number, height: number, pixels: number, screen: number): { w: number; h: number; pixelW: number; pixelH: number } {
  const k = screen > 0 ? Math.min(1, pixels / screen) : 1;
  const w = Math.max(1, Math.round(width * k));
  const h = Math.max(1, Math.round(height * k));
  return { w, h, pixelW: Math.round(w * screen), pixelH: Math.round(h * screen) };
}
