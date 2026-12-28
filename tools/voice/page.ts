/** The voice chat of the app in a browser page, with a microphone the test speaks into (tools/voice/live.mjs). */
import { VoiceCall, type VoiceState } from '../../src/features/voice/live/call.ts';
import { openRtc } from '../../src/features/voice/live/rtc.ts';

const w = window as unknown as Record<string, unknown>;
const ctx = new AudioContext();
let voice: { gain: GainNode; stream: MediaStreamAudioDestinationNode } | null = null;
let asked = 0;

/** A made-up voice: a tone with overtones that trembles like speech, over the faint noise of a room. */
function mouth(tone: number): MediaStreamTrack {
  const out = ctx.createMediaStreamDestination();
  const gain = ctx.createGain();
  gain.gain.value = 0;
  const shape = ctx.createGain();
  shape.gain.value = 0.25;
  const wobble = ctx.createOscillator();
  wobble.frequency.value = 5;
  const depth = ctx.createGain();
  depth.gain.value = 0.12;
  wobble.connect(depth).connect(shape.gain);
  const o = ctx.createOscillator();
  o.frequency.value = tone;
  o.connect(shape).connect(gain).connect(out);
  const noise = ctx.createBufferSource();
  noise.buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() - 0.5) * 0.0006;
  noise.loop = true;
  noise.connect(out);
  for (const n of [wobble, o, noise]) n.start();
  voice = { gain, stream: out };
  return out.stream.getAudioTracks()[0]!;
}

const ears = new Map<MediaStreamTrack, AnalyserNode>();
/** The tones that really sound here now. */
function tones(list: number[]): number[] {
  const heard: number[] = [];
  for (const a of ears.values()) {
    const bins = new Float32Array(a.frequencyBinCount);
    a.getFloatFrequencyData(bins);
    const at = (f: number) => bins[Math.round((f / ctx.sampleRate) * a.fftSize)]!;
    for (const f of list) if (at(f) > -55 && at(f) > at(f + 150) + 12) heard.push(f);
  }
  return heard;
}

w.start = (url: string, room: string, instance: string, token: string, tone: number) => {
  const real = openRtc()!;
  const states: VoiceState[] = [];
  // `room/<id>` or `crew/<id>`; without a word before it a game room.
  const [kind, id] = room.includes('/') ? (room.split('/') as ['room' | 'crew', string]) : (['game', room] as const);
  const call = new VoiceCall({
    url, kind, room: id, instance, getAccessToken: async () => (w.token as string) ?? token, onState: (s) => { states.push(s); w.state = s; },
    rtc: {
      ...real,
      mic: async () => { asked += 1; if (w.refuse) throw new Error('denied'); return mouth(tone); },
      play: (track) => {
        const p = real.play(track);
        const a = ctx.createAnalyser();
        a.fftSize = 2048;
        a.smoothingTimeConstant = 0;
        const s = ctx.createMediaStreamSource(new MediaStream([track]));
        s.connect(a);
        ears.set(track, a);
        return { stop: () => { p.stop(); s.disconnect(); ears.delete(track); } };
      },
    },
  });
  w.call = call;
  w.state = call.state;
  w.states = states;
};
w.talk = (on: boolean) => { voice!.gain.gain.setValueAtTime(on ? 1 : 0, ctx.currentTime); return Date.now(); };
w.tones = tones;
w.asked = () => asked;
/** Follows one tone closely: when it began and how long it lasted here. */
w.follow = (tone: number, ms: number) => new Promise((done) => {
  const t0 = performance.now();
  let first = 0;
  let last = 0;
  const id = setInterval(() => {
    const now = performance.now();
    if (tones([tone]).length > 0) { first ||= now; last = now; }
    if (now - t0 > ms) { clearInterval(id); done({ first: first ? Date.now() - (now - first) : 0, ms: last - first }); }
  }, 5);
});
w.stats = async () => {
  const c = w.call as { up: { pc: RTCPeerConnection } | null; down: { pc: RTCPeerConnection } | null };
  const out: Record<string, unknown> = {};
  if (c.up) (await c.up.pc.getStats()).forEach((r: { type: string }) => { if (r.type === 'outbound-rtp' || r.type === 'codec') out[r.type] = r; });
  if (c.down) (await c.down.pc.getStats()).forEach((r: { type: string; mid?: string }) => { if (r.type === 'inbound-rtp') out[`in${r.mid}`] = r; });
  return out;
};
