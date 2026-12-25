import type { Rtc } from './call.ts';

/**
 * WebRTC of the browser (the app has `rtc.native.ts`). A browser may refuse to let a sound start before the page was touched; the voices that wait then
 * start with the next touch anywhere.
 */
const waiting = new Set<HTMLAudioElement>();
let listening = false;
const wake = () => { for (const a of waiting) void a.play().then(() => waiting.delete(a), () => undefined); };

/** Speech is this much louder than the room, and never quieter than a whisper close to the microphone (-54 dB). */
const OVER_ROOM = 3;
const WHISPER = 0.002;
const LOOK_MS = 20;
/** The voice stays open this long after the last sound: no word ends early, no pause between words closes it. */
const STAY_MS = 1200;

/** Phones have an encoder that follows the noise of the room; the one on computers sends the noise until it has heard the first loud word. */
const isComputer = (): boolean => navigator.maxTouchPoints < 2 && !/Android|iPhone|iPad|Mobile/.test(navigator.userAgent);

function listen(track: MediaStreamTrack, heard: (speech: boolean) => void): { stop(): void } | null {
  if (!isComputer() || typeof AudioContext === 'undefined') return null;
  // A copy: switching the track off that is sent must not deafen the listener.
  const copy = track.clone();
  copy.enabled = true;
  const ctx = new AudioContext();
  const a = ctx.createAnalyser();
  a.fftSize = 1024;
  ctx.createMediaStreamSource(new MediaStream([copy])).connect(a);
  const wave = new Float32Array(a.fftSize);
  let room = WHISPER / OVER_ROOM;
  let until = 0;
  let open = false;
  const id = setInterval(() => {
    // Not running (no touch yet, a page in the background): the encoder decides alone.
    if (ctx.state !== 'running') { if (!open) heard((open = true)); return; }
    a.getFloatTimeDomainData(wave);
    const level = Math.sqrt(wave.reduce((x, y) => x + y * y, 0) / wave.length);
    // The room is what is left between the words: quickly down, slowly up.
    room = level < room ? room + (level - room) * 0.2 : room * 1.002 + 1e-7;
    const now = performance.now();
    if (level > Math.max(WHISPER, room * OVER_ROOM)) until = now + STAY_MS;
    if (open !== now < until) heard((open = !open));
  }, LOOK_MS);
  return { stop: () => { clearInterval(id); copy.stop(); void ctx.close(); } };
}

export function openRtc(): Rtc | null {
  if (typeof RTCPeerConnection === 'undefined' || !globalThis.navigator?.mediaDevices?.getUserMedia) return null;
  if (!listening && typeof document !== 'undefined') {
    listening = true;
    for (const e of ['pointerdown', 'touchend', 'keydown']) document.addEventListener(e, wake, { capture: true, passive: true });
  }
  return {
    peer: (ice) => new RTCPeerConnection({ iceServers: ice as RTCIceServer[], bundlePolicy: 'max-bundle' }),
    async mic() {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }, video: false });
        return s.getAudioTracks()[0]!;
      } catch (e) {
        throw new Error((e as DOMException).name === 'NotAllowedError' ? 'denied' : 'device');
      }
    },
    listen,
    play(track) {
      track.enabled = true;
      const a = document.createElement('audio');
      a.autoplay = true;
      a.setAttribute('playsinline', '');
      a.srcObject = new MediaStream([track]);
      a.style.display = 'none';
      document.body.appendChild(a);
      void a.play().catch(() => waiting.add(a));
      return { stop: () => { waiting.delete(a); track.enabled = false; a.srcObject = null; a.remove(); } };
    },
    active: () => undefined,
  };
}
