/** The colour the marks start with: the opposite of the picture's ruling colour. Pure. */
export interface Pixels { width: number; height: number; /** Red, green, blue, opacity. */ data: Uint8Array }

/** When nothing could be read: bright on almost everything the app shows. */
export const PLAIN = '#FF3B4E';

function hexOf(h: number, s: number, l: number): string {
  const part = (n: number) => {
    const k = (n + h / 30) % 12;
    const v = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255).toString(16).padStart(2, '0');
  };
  return `#${part(0)}${part(8)}${part(4)}`.toUpperCase();
}

/** Every pixel votes for its hue, a strong and light one louder than a pale or dark one; the winner is turned half round, light on a dark picture and deep on a light one. */
export function oppositeOf({ data }: Pixels): string {
  const votes = new Float64Array(36);
  let light = 0;
  let seen = 0;
  for (let i = 0; i + 3 < data.length; i += 4) {
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    light += 0.299 * r + 0.587 * g + 0.114 * b;
    seen += 1;
    const most = Math.max(r, g, b);
    const gap = most - Math.min(r, g, b);
    if (gap === 0) continue;
    const hue = most === r ? ((g - b) / gap + 6) % 6 : most === g ? (b - r) / gap + 2 : (r - g) / gap + 4;
    votes[Math.floor(hue * 6) % 36]! += (gap / most) * (most / 255);
  }
  if (seen === 0) return PLAIN;
  const dark = light / seen < 110;
  const top = votes.reduce((best, v, i) => (v > votes[best]! ? i : best), 0);
  // a grey picture has no opposite: the red everybody knows
  if (votes[top]! / seen < 0.004) return PLAIN;
  return hexOf((top * 10 + 5 + 180) % 360, 1, dark ? 0.58 : 0.45);
}
