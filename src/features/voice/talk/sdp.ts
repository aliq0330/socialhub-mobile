/**
 * How a voice is sent (docs/VOICE.md): Opus, one channel, 32 kbit/s, which is as good as speech gets; the computer's own error correction on; and
 * "discontinuous transmission": while nobody speaks the encoder sends nothing but a sign of life about twice a second. The encoder decides that inside
 * itself, before a packet is made, so the first syllable is never cut off. Packets of 40 ms instead of 20 halve the cost of their envelopes.
 */
export const VOICE_BITRATE = 32_000;
const WANTED = { minptime: 10, useinbandfec: 1, usedtx: 1, stereo: 0, 'sprop-stereo': 0, maxaveragebitrate: VOICE_BITRATE } as const;
export const PACKET_MS = 40;

/** The server's answer, with these wishes for our own encoder written into it. */
export function tuneAnswer(sdp: string): string {
  const eol = sdp.includes('\r\n') ? '\r\n' : '\n';
  const lines = sdp.split(/\r?\n/);
  const opus = lines.map((l) => /^a=rtpmap:(\d+) opus\/48000/i.exec(l)?.[1]).find((x) => x !== undefined);
  if (opus === undefined) return sdp;
  const old = lines.find((l) => l.startsWith(`a=fmtp:${opus} `))?.slice(`a=fmtp:${opus} `.length) ?? '';
  const params = new Map(old.split(';').map((p) => p.trim()).filter(Boolean).map((p) => { const i = p.indexOf('='); return [i < 0 ? p : p.slice(0, i), i < 0 ? '' : p.slice(i + 1)] as const; }));
  for (const [k, v] of Object.entries(WANTED)) params.set(k, String(v));
  const fmtp = `a=fmtp:${opus} ${[...params].map(([k, v]) => (v === '' ? k : `${k}=${v}`)).join(';')}`;
  const out: string[] = [];
  for (const l of lines) {
    if (l.startsWith(`a=fmtp:${opus} `) || /^a=ptime:/.test(l)) continue;
    out.push(l);
    if (l.toLowerCase().startsWith(`a=rtpmap:${opus} opus`)) out.push(fmtp, `a=ptime:${PACKET_MS}`);
  }
  return out.join(eol);
}
