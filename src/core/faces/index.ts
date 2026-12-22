/**
 * Which of the two avatar faces a person has, for the round pictures in lists. The avatar module registers how to read it
 * (`registerFaceLoader`); shared components only ask by user id, so they never depend on a feature. Requests made in the
 * same frame go out as one query, and answers are kept for the run of the app.
 */
import { useEffect } from 'react';
import { create } from 'zustand';

export type FaceSex = 'female' | 'male';
export type FaceLoader = (userIds: readonly string[]) => Promise<ReadonlyMap<string, FaceSex>>;

interface FaceState {
  /** `null` = asked and unknown (no avatar, or not visible to me). */
  faces: Record<string, FaceSex | null>;
}

const useFaceStore = create<FaceState>(() => ({ faces: {} }));

let loader: FaceLoader | null = null;
let queue = new Set<string>();
let scheduled = false;

async function flush() {
  scheduled = false;
  const ids = [...queue];
  queue = new Set();
  if (!loader || ids.length === 0) return;
  try {
    const found = await loader(ids);
    useFaceStore.setState((s) => {
      const faces = { ...s.faces };
      for (const id of ids) faces[id] = found.get(id) ?? null;
      return { faces };
    });
  } catch {
    // A missing face is not an error worth showing: the initials stay, and the next screen asks again.
  }
}

export function registerFaceLoader(fn: FaceLoader | null): void {
  loader = fn;
}

/** Remember a face that is already known (my own avatar right after saving it). */
export function rememberFace(userId: string, sex: FaceSex): void {
  useFaceStore.setState((s) => ({ faces: { ...s.faces, [userId]: sex } }));
}

export function useFaceSex(userId: string | null | undefined): FaceSex | null {
  const known = useFaceStore((s) => (userId ? s.faces[userId] : undefined));
  useEffect(() => {
    if (!userId || known !== undefined) return;
    queue.add(userId);
    if (!scheduled) {
      scheduled = true;
      setTimeout(() => void flush(), 0);
    }
  }, [userId, known]);
  return known ?? null;
}
