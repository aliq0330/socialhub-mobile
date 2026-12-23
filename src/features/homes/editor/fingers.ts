/** What the fingers do: the editor's hands, or the camera of somebody walking. */
export interface Fingers {
  begin(x: number, y: number): void;
  move(x: number, y: number, dx: number, dy: number): void;
  end(): void;
  cancel(): void;
  tap(x: number, y: number): void;
  slide(dx: number, dy: number): void;
  zoom(ratio: number): void;
}

/**
 * A screen reports a finger up to 240 times a second, a picture is drawn 30 or 60 times: every movement is only noted here and handed on once per picture, as one.
 * What begins or ends a touch is handed on at once, after the movement that came before it.
 */
export class FingerQueue implements Fingers {
  private moved: { x: number; y: number; dx: number; dy: number } | null = null;
  private slid: { dx: number; dy: number } | null = null;
  private ratio = 1;
  private readonly to: () => Fingers | null;

  constructor(to: () => Fingers | null) {
    this.to = to;
  }

  /** Before every picture. */
  flush(): void {
    const { moved, slid, ratio } = this;
    this.moved = this.slid = null;
    this.ratio = 1;
    const to = this.to();
    if (!to) return;
    if (slid) to.slide(slid.dx, slid.dy);
    if (ratio !== 1) to.zoom(ratio);
    if (moved) to.move(moved.x, moved.y, moved.dx, moved.dy);
  }
  begin(x: number, y: number): void {
    this.flush();
    this.to()?.begin(x, y);
  }
  move(x: number, y: number, dx: number, dy: number): void {
    this.moved = { x, y, dx: (this.moved?.dx ?? 0) + dx, dy: (this.moved?.dy ?? 0) + dy };
  }
  end(): void {
    this.flush();
    this.to()?.end();
  }
  cancel(): void {
    this.flush();
    this.to()?.cancel();
  }
  tap(x: number, y: number): void {
    this.flush();
    this.to()?.tap(x, y);
  }
  slide(dx: number, dy: number): void {
    this.slid = { dx: (this.slid?.dx ?? 0) + dx, dy: (this.slid?.dy ?? 0) + dy };
  }
  zoom(ratio: number): void {
    this.ratio *= ratio;
  }
}
