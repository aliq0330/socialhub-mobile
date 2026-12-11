import { useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler';

interface CameraSurfaceProps {
  /** One finger moved by this many pixels since the last call (turn / tilt the camera). */
  onDrag: (dx: number, dy: number) => void;
  /** Two fingers: finger distance now / finger distance at the previous call (zoom). */
  onPinch: (ratio: number) => void;
  /** First touch of a gesture (used to hide the hint). */
  onGestureStart?: () => void;
  children: ReactNode;
}

/** A drag must travel this far (px) before it turns the camera, so a plain tap on a name tag still opens that player. */
const DRAG_START_PX = 8;

/**
 * The camera control is the 3D view itself: one finger drags to turn and tilt, two fingers pinch to zoom.
 * It uses the native gesture recogniser (not the React Native responder system), because the responder system hands touches to one view
 * at a time: while a thumb held the joystick the camera would not move. Here the joystick and the view each track their own finger.
 * The controls (joystick, buttons) sit above the view as siblings and keep their own touches.
 */
export function CameraSurface({ onDrag, onPinch, onGestureStart, children }: CameraSurfaceProps) {
  const cb = useRef({ onDrag, onPinch, onGestureStart });
  cb.current = { onDrag, onPinch, onGestureStart };
  /** While two fingers pinch, the one-finger drag is ignored (the pinch centre moves too); the first drag step after it is skipped. */
  const mode = useRef({ pinching: false, skip: false });

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: DRAG_START_PX,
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
  const gesture = useSimultaneousGestures(pan, pinch);

  return (
    <GestureDetector gesture={gesture}>
      <View style={StyleSheet.absoluteFill}>{children}</View>
    </GestureDetector>
  );
}
