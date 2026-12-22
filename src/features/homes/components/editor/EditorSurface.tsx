import { useRef, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';

/** What the fingers do: the editor's hands, or the camera of somebody walking. */
export interface Fingers {
  begin(x: number, y: number): void;
  move(x: number, y: number, dx: number, dy: number): void;
  end(): void;
  cancel(): void;
  tap(x: number, y: number): void;
  slide(dx: number, dy: number): void;
  zoom(ratio: number): void;
}

const TAP_PX = 10;
const TAP_MS = 350;

/** The picture of the home takes every finger: one draws, drags a thing or turns the view; two zoom and slide. */
export function EditorSurface({ hands, children }: { hands: Fingers; children: ReactNode }) {
  const mode = useRef<'idle' | 'one' | 'two'>('idle');
  const skip = useRef(false);
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onBegin: (e) => {
      mode.current = 'one';
      hands.begin(e.x, e.y);
    },
    onUpdate: (e) => {
      if (e.numberOfPointers > 1 || mode.current === 'two') {
        if (mode.current !== 'two') {
          mode.current = 'two';
          hands.cancel();
          skip.current = true;
        }
        // the first step after a finger came or went is a jump of the middle, not a movement
        if (skip.current || e.numberOfPointers < 2) skip.current = false;
        else hands.slide(e.changeX, e.changeY);
        return;
      }
      hands.move(e.x, e.y, e.changeX, e.changeY);
    },
    onFinalize: () => {
      if (mode.current === 'one') hands.end();
      mode.current = 'idle';
    },
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    onUpdate: (e) => {
      if (mode.current === 'one') {
        mode.current = 'two';
        hands.cancel();
      }
      hands.zoom(e.scaleChange);
    },
  });
  const tap = useTapGesture({ runOnJS: true, maxDistance: TAP_PX, maxDuration: TAP_MS, onActivate: (e) => hands.tap(e.x, e.y) });
  const gesture = useSimultaneousGestures(pan, pinch, tap);
  // the wheel of a mouse, on the web
  const wheel = Platform.OS === 'web' ? { onWheel: (e: { deltaY: number }) => hands.zoom(Math.exp(-e.deltaY * 0.0015)) } : {};
  return (
    <GestureDetector gesture={gesture}>
      <View style={StyleSheet.absoluteFill} {...wheel}>
        {children}
      </View>
    </GestureDetector>
  );
}
