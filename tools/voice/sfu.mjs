/**
 * A stand-in for Cloudflare's Realtime SFU on this machine, for the voice tests: the same HTTPS calls, and behind them real WebRTC (werift: ICE, DTLS,
 * SRTP) that passes every packet on unchanged. It refuses what the real one refuses: a second exchange on a connection that still owes an answer (406),
 * a voice that has sent nothing yet (at once, without waiting for it), a wrong key; and it forgets a voice that has been silent for 30 seconds. It counts what it passes on.
 */
import { randomUUID } from 'node:crypto';
import { createSocket } from 'node:dgram';
import { createServer } from 'node:http';

import { MediaStreamTrack, RTCPeerConnection, RTCRtpCodecParameters } from '../../server/voice/node_modules/werift/lib/index.mjs';

const OPUS = () => new RTCRtpCodecParameters({ mimeType: 'audio/opus', clockRate: 48000, channels: 2, payloadType: 111, parameters: 'minptime=10;useinbandfec=1' });
const FORGET_MS = 30_000;

/** werift insists on asking a STUN server for its own address and waits 5 s for one on the internet; this one answers it here. */
function startStun(port) {
  const s = createSocket('udp4');
  s.on('message', (m, from) => {
    const r = Buffer.alloc(32);
    r.writeUInt16BE(0x0101, 0);
    r.writeUInt16BE(12, 2);
    m.copy(r, 4, 4, 20);
    r.writeUInt32BE(0x00200008, 20);
    r.writeUInt16BE(1, 24);
    r.writeUInt16BE(from.port ^ 0x2112, 26);
    from.address.split('.').forEach((b, i) => { r[28 + i] = Number(b) ^ m[4 + i]; });
    s.send(r, from.port, from.address);
  }).bind(port, '0.0.0.0');
  return s;
}

export function startSfu(port, { app = 'app', secret = 'secret' } = {}) {
  const stun = startStun(port);
  const sessions = new Map();
  const seen = { calls: [], refused: [] };
  const make = () => {
    const id = randomUUID().replaceAll('-', '');
    const pc = new RTCPeerConnection({ codecs: { audio: [OPUS()], video: [] }, iceServers: [{ urls: `stun:127.0.0.1:${port}` }], bundlePolicy: 'max-bundle' });
    const s = { id, pc, local: new Map(), subs: new Map(), owes: false, out: { packets: 0, bytes: 0 }, in: { packets: 0, bytes: 0 } };
    sessions.set(id, s);
    return s;
  };
  const fail = (code, status = 200) => Object.assign(new Error(code), { status });
  const alive = (t) => t && t.last > 0 && Date.now() - t.last < FORGET_MS;

  async function publish(s, body) {
    if (s.owes) throw fail('invalid_session_description', 406);
    const [want] = body.tracks;
    const track = { name: want.trackName, subs: new Set(), last: 0 };
    s.pc.onTrack.subscribe((t) => {
      t.onReceiveRtp.subscribe((rtp) => {
        track.last = Date.now();
        s.in.packets += 1;
        s.in.bytes += rtp.serialize().length + 38;
        for (const sub of track.subs) {
          sub.session.out.packets += 1;
          // RTP plus its envelope: SRTP 10, UDP 8, IP 20 bytes.
          sub.session.out.bytes += rtp.serialize().length + 38;
          sub.track.writeRtp(rtp.clone());
        }
      });
    });
    await s.pc.setRemoteDescription(body.sessionDescription);
    await s.pc.setLocalDescription(await s.pc.createAnswer());
    s.local.set(want.trackName, track);
    return { sessionDescription: { type: 'answer', sdp: s.pc.localDescription.sdp }, tracks: [{ mid: want.mid, trackName: want.trackName }], requiresImmediateRenegotiation: false };
  }
  async function pull(s, body) {
    if (s.owes) throw fail('invalid_session_description', 406);
    const tracks = [];
    const added = [];
    for (const want of body.tracks) {
      const from = sessions.get(want.sessionId)?.local.get(want.trackName);
      if (!alive(from)) { tracks.push({ mid: '', errorCode: 'not_found_track_error', errorDescription: 'Track not found on remote peer' }); continue; }
      const track = new MediaStreamTrack({ kind: 'audio' });
      const tr = s.pc.addTransceiver(track, { direction: 'sendonly' });
      const row = { sessionId: want.sessionId, trackName: want.trackName, mid: '' };
      tracks.push(row);
      added.push({ row, tr, sub: { session: s, track }, from });
    }
    // Measured at the real one (2026-12-26): it does not wait for a voice, and a new connection gets an offer even when no voice came.
    if (added.length === 0 && s.subs.size === 0 && !s.pc.remoteDescription) return { tracks, sessionDescription: { type: 'offer', sdp: 'v=0\r\n' }, requiresImmediateRenegotiation: true };
    await s.pc.setLocalDescription(await s.pc.createOffer());
    for (const a of added) { a.row.mid = String(a.tr.mid); s.subs.set(a.row.mid, a); a.from.subs.add(a.sub); }
    s.owes = true;
    return { tracks, sessionDescription: { type: 'offer', sdp: s.pc.localDescription.sdp }, requiresImmediateRenegotiation: true };
  }
  const server = createServer((req, res) => {
    let text = '';
    req.on('data', (d) => { text += d; });
    req.on('end', () => void (async () => {
      const say = (status, v) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(v)); };
      const [, , , , id, ...rest] = req.url.split('/');
      const what = `${req.method} ${rest.join('/') || id}`;
      seen.calls.push(what);
      try {
        if (req.headers.authorization !== `Bearer ${secret}`) throw fail('unauthorized', 401);
        if (/^\/turn\/keys\//.test(req.url)) return say(201, { iceServers: [] });
        if (!req.url.startsWith(`/apps/${app}/sessions/`)) throw fail('not_found', 404);
        if (id === 'new') return say(201, { sessionId: make().id });
        const s = sessions.get(id);
        if (!s) throw fail('session_error', 410);
        const body = text ? JSON.parse(text) : {};
        if (what === 'POST tracks/new') return say(200, body.tracks[0].location === 'local' ? await publish(s, body) : await pull(s, body));
        if (what === 'PUT renegotiate') {
          if (!s.owes) throw fail('invalid_session_description', 406);
          await s.pc.setRemoteDescription(body.sessionDescription);
          s.owes = false;
          return say(200, {});
        }
        if (what === 'PUT tracks/close') {
          const tracks = body.tracks.map(({ mid }) => {
            const a = s.subs.get(mid);
            if (!a) return { mid, errorCode: 'close_track_error', errorDescription: 'gone' };
            a.from.subs.delete(a.sub);
            s.subs.delete(mid);
            return { mid };
          });
          return say(200, { tracks, requiresImmediateRenegotiation: false });
        }
        throw fail('not_found', 404);
      } catch (e) {
        seen.refused.push(`${what}: ${e.message}`);
        return say(e.status ?? 500, { errorCode: e.status ? e.message : 'internal_error', errorDescription: String(e.stack ?? e) });
      }
    })());
  }).listen(port);
  return {
    url: `http://127.0.0.1:${port}`,
    seen,
    /** Everything passed on so far. */
    out: () => [...sessions.values()].reduce((a, s) => ({ packets: a.packets + s.out.packets, bytes: a.bytes + s.out.bytes }), { packets: 0, bytes: 0 }),
    in: () => [...sessions.values()].reduce((a, s) => ({ packets: a.packets + s.in.packets, bytes: a.bytes + s.in.bytes }), { packets: 0, bytes: 0 }),
    subs: () => [...sessions.values()].reduce((a, s) => a + s.subs.size, 0),
    /** The network of every connection goes dead, as when a phone changes from Wi-Fi to the mobile network. */
    cut: async () => { for (const s of sessions.values()) await s.pc.close().catch(() => undefined); sessions.clear(); },
    stop: async () => { stun.close(); server.close(); for (const s of sessions.values()) await s.pc.close().catch(() => undefined); },
  };
}
