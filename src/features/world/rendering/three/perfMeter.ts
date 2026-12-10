// Pure measuring helpers for the room's performance overlay (no Three.js, no React): unit-tested under `node --test`.

export interface PerfSnapshot {
  /** Frames per second drawn in the window. */
  fps: number;
  /** The longest gap between two drawn frames in the window (ms): spikes show here even when the average looks fine. */
  worstMs: number;
  /** Average time `draw` itself took (ms): the JavaScript side of a frame. */
  drawMs: number;
}

/** Collects drawn frames; `take` closes the current window and starts a new one. */
export function createPerfMeter() {
  let last = 0;
  let intervals = 0;
  let intervalSum = 0;
  let worst = 0;
  let draws = 0;
  let drawSum = 0;
  return {
    /** Call once per drawn frame with the frame time (ms) and how long drawing it took (ms). */
    frame(now: number, drawMs: number): void {
      if (last > 0) {
        const gap = now - last;
        intervals++;
        intervalSum += gap;
        if (gap > worst) worst = gap;
      }
      last = now;
      draws++;
      drawSum += drawMs;
    },
    /** The numbers of the window so far, or null when it holds too little to say anything. Resets the window. */
    take(): PerfSnapshot | null {
      if (intervals === 0 || intervalSum <= 0) return null;
      const snap = { fps: (intervals * 1000) / intervalSum, worstMs: worst, drawMs: drawSum / Math.max(1, draws) };
      intervals = 0;
      intervalSum = 0;
      worst = 0;
      draws = 0;
      drawSum = 0;
      return snap;
    },
  };
}

export interface LoadSummary {
  count: number;
  lastMs: number;
  avgMs: number;
  maxMs: number;
}

/** How long full 3D avatars took to appear (build + apply), over the whole visit. */
export function createLoadLog() {
  let count = 0;
  let last = 0;
  let sum = 0;
  let max = 0;
  return {
    add(ms: number): void {
      if (!Number.isFinite(ms) || ms < 0) return;
      count++;
      last = ms;
      sum += ms;
      if (ms > max) max = ms;
    },
    summary(): LoadSummary {
      return { count, lastMs: last, avgMs: count ? sum / count : 0, maxMs: max };
    },
  };
}
