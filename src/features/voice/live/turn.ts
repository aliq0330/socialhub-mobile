import type { VoiceKind } from '../talk/wire.ts';

/**
 * One voice at a time (docs/VOICE.md): whoever is in a game hears the game, in a venue the venue, anywhere else in the app their group. Places say that
 * one is in them; the innermost has the turn, and the others let go of it and take it back by themselves. Pure.
 */
const INNER: readonly VoiceKind[] = ['game', 'room', 'crew'];
const claims = new Map<VoiceKind, number>();
const listeners = new Set<() => void>();
const tell = () => { for (const l of [...listeners]) l(); };

/** I am in a place of this kind now; call the answer when leaving it. */
export function claimVoice(kind: VoiceKind): () => void {
  claims.set(kind, (claims.get(kind) ?? 0) + 1);
  tell();
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    claims.set(kind, (claims.get(kind) ?? 1) - 1);
    tell();
  };
}

/** The place whose voice is heard now. */
export const voiceTurn = (): VoiceKind | null => INNER.find((k) => (claims.get(k) ?? 0) > 0) ?? null;

export function onVoiceTurn(changed: () => void): () => void {
  listeners.add(changed);
  return () => { listeners.delete(changed); };
}
