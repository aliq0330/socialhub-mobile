import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { chooseVisiblePhotos, libraryAccess, libraryPage, onLibraryChange, type LibraryAccess, type LibraryPhoto } from '../services/photoLibrary';

const PAGE = 60;

export interface PhotoLibrary {
  /** null while it is being found out. */
  access: LibraryAccess | null;
  photos: readonly LibraryPhoto[];
  loading: boolean;
  /** Shows the system's question. */
  ask(): void;
  /** Lets the person make more photos visible (`limited`). */
  chooseMore(): void;
  loadMore(): void;
}

/** The newest photos of the phone while the attachment panel is open. Permission is only asked for by `ask`. */
export function usePhotoLibrary(): PhotoLibrary {
  const [access, setAccess] = useState<LibraryAccess | null>(null);
  const [photos, setPhotos] = useState<readonly LibraryPhoto[]>([]);
  const [loading, setLoading] = useState(false);
  const alive = useRef(true);
  /** How far the library was read, whether it ended, and which reading is the current one. */
  const read = useRef({ offset: 0, end: false, busy: false, turn: 0 });

  const loadPage = useCallback(async (fresh: boolean) => {
    const r = read.current;
    if (!fresh && (r.busy || r.end)) return;
    const turn = fresh ? ++r.turn : r.turn;
    // A refresh reads as much as is already on the screen, so the grid does not jump back to its first page.
    const offset = fresh ? 0 : r.offset;
    const limit = fresh ? Math.max(PAGE, r.offset) : PAGE;
    r.busy = true;
    setLoading(true);
    const page = await libraryPage(offset, limit).catch(() => []);
    if (!alive.current || turn !== r.turn) return;
    r.busy = false;
    r.offset = offset + page.length;
    r.end = page.length < limit;
    setLoading(false);
    // A photo taken meanwhile moves the others down by one: never list the same one twice.
    setPhotos((cur) => (fresh ? page : [...cur, ...page.filter((p) => !cur.some((c) => c.id === p.id))]));
  }, []);

  const refresh = useCallback(
    async (ask: boolean) => {
      const next = await libraryAccess(ask);
      if (!alive.current) return;
      setAccess(next);
      if (next === 'all' || next === 'limited') void loadPage(true);
    },
    [loadPage],
  );

  useEffect(() => {
    alive.current = true;
    void refresh(false);
    // Back from the phone's settings, or from the camera.
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh(false);
    });
    return () => {
      alive.current = false;
      app.remove();
    };
  }, [refresh]);

  const visible = access === 'all' || access === 'limited';
  useEffect(() => (visible ? onLibraryChange(() => void loadPage(true)) : undefined), [visible, loadPage]);

  return {
    access,
    photos,
    loading,
    ask: useCallback(() => void refresh(true), [refresh]),
    chooseMore: useCallback(() => void chooseVisiblePhotos().catch(() => undefined), []),
    loadMore: useCallback(() => void loadPage(false), [loadPage]),
  };
}
