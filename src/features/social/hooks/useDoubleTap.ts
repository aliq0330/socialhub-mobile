import { useCallback, useEffect, useRef } from 'react';

import { classifyTap, DOUBLE_TAP_MS } from '../domain/doubleTap';

/**
 * One press handler that tells a double tap from a single tap. A single tap is reported after the double-tap window has passed
 * without a second tap (only when `onSingle` is given, so a screen with no single-tap action never waits).
 */
export function useDoubleTap(onDouble: () => void, onSingle?: () => void): () => void {
  const last = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const double = useRef(onDouble);
  const single = useRef(onSingle);
  // The newest handlers are kept for the next tap (assigned after each render, never during it).
  useEffect(() => {
    double.current = onDouble;
    single.current = onSingle;
  });

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return useCallback(() => {
    const result = classifyTap(last.current, Date.now());
    last.current = result.lastAt;
    if (result.kind === 'double') {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      double.current();
      return;
    }
    if (single.current) {
      timer.current = setTimeout(() => {
        timer.current = null;
        single.current?.();
      }, DOUBLE_TAP_MS);
    }
  }, []);
}
