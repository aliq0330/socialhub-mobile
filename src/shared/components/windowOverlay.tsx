import type { ComponentType } from 'react';
import { create } from 'zustand';

/**
 * A sheet is a window of its own: what floats over the pages (the button for a bug report) would lie under it. The one thing that floats is put
 * here, and every sheet shows it too.
 */
const useOverlay = create<{ Floating: ComponentType | null }>(() => ({ Floating: null }));
export const setWindowOverlay = (Floating: ComponentType | null): void => useOverlay.setState({ Floating });

export function WindowOverlay() {
  const Floating = useOverlay((s) => s.Floating);
  return Floating ? <Floating /> : null;
}
