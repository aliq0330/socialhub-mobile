import { useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';

interface CameraSurfaceProps {
  /** One finger moved by this many pixels since the last call (turn / tilt the camera). */
  onDrag: (dx: number, dy: number) => void;
  /** Two fingers: finger distance now / finger distance at the previous call (zoom). */
  onPinch: (ratio: number) => void;
  /** A short tap (finger down and up almost in place) at this position, in the view's own pixels. */
  onTap?: (x: number, y: number) => void;
  /** First touch of a gesture (used to hide the hint). */
  onGestureStart?: () => void;
  children: ReactNode;
}

/** A touch that stays within this many pixels and ends quickly is a tap, not a drag (the view still turns with its first pixel). */
const TAP_MAX_DISTANCE_PX = 10;
const TAP_MAX_MS = 350;

/**
 * The camera control is the 3D view itself: one finger drags to turn and tilt, two fingers pinch to zoom.
 * It uses the native gesture recogniser (not the React Native responder system), because the responder system hands touches to one view
 * at a time: while a thumb held the joystick the camera would not move. Here the joystick and the view each track their own finger.
 * There is no dead zone: the view turns from the first pixel. Name tags therefore take no touches themselves; a short tap is reported
 * through `onTap` and matched to the tags. The controls (joystick, buttons) sit above the view as siblings and keep their own touches.
 */
export function CameraSurface({ onDrag, onPinch, onTap, onGestureStart, children }: CameraSurfaceProps) {
  const cb = useRef({ onDrag, onPinch, onTap, onGestureStart });
  cb.current = { onDrag, onPinch, onTap, onGestureStart };
  /** While two fingers pinch, the one-finger drag is ignored (the pinch centre moves too); the first drag step after it is skipped. */
  const mode = useRef({ pinching: false, skip: false });

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onBegin: () => cb.current.onGestureStart?.(),
    onUpdate: (e) => {
      const m = mode.current;
      if (m.pinching) return;
      if (m.skip) {
        m.skip = false;
        return;
      }
      cb.current.onDrag(e.changeX, e.changeY);
    },
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    onBegin: () => {
      mode.current.pinching = true;
      cb.current.onGestureStart?.();
    },
    onUpdate: (e) => cb.current.onPinch(e.scaleChange),
    onFinalize: () => {
      mode.current.pinching = false;
      mode.current.skip = true;
    },
  });
  const tap = useTapGesture({
    runOnJS: true,
    maxDistance: TAP_MAX_DISTANCE_PX,
    maxDuration: TAP_MAX_MS,
    onActivate: (e) => cb.current.onTap?.(e.x, e.y),
  });
  const gesture = useSimultaneousGestures(pan, pinch, tap);

  return (
    <GestureDetector gesture={gesture}>
      <View style={StyleSheet.absoluteFill}>{children}</View>
    </GestureDetector>
  );
}
