import { useMemo, useRef, type ReactNode } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';

interface CameraSurfaceProps {
  /** One finger moved by this many pixels since the last call (turn / tilt the camera). */
  onDrag: (dx: number, dy: number) => void;
  /** Two fingers: new finger distance / previous finger distance for this step (zoom). */
  onPinch: (ratio: number) => void;
  /** First touch of a gesture (used to hide the hint). */
  onGestureStart?: () => void;
  children: ReactNode;
}

/** A drag further than this (px) takes the touch over from a child (a name tag) so that a drag that starts on a tag still turns the camera. */
const TAKE_OVER_PX = 8;

/**
 * The camera control is the 3D view itself: one finger drags to turn and tilt, two fingers pinch to zoom. The controls (joystick,
 * buttons) sit above it as siblings and take their own touches; a plain tap on a name tag still opens that player.
 */
export function CameraSurface({ onDrag, onPinch, onGestureStart, children }: CameraSurfaceProps) {
  const cb = useRef({ onDrag, onPinch, onGestureStart });
  cb.current = { onDrag, onPinch, onGestureStart };
  const last = useRef({ x: 0, y: 0, pinch: 0, count: 0 });

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) + Math.abs(g.dy) > TAKE_OVER_PX,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          last.current = { x: 0, y: 0, pinch: 0, count: e.nativeEvent.touches.length };
          cb.current.onGestureStart?.();
        },
        onPanResponderMove: (e, g) => {
          const touches = e.nativeEvent.touches;
          const l = last.current;
          const two = touches.length >= 2;
          const dist = two ? Math.hypot(touches[0]!.pageX - touches[1]!.pageX, touches[0]!.pageY - touches[1]!.pageY) : 0;
          // A finger added or lifted moves the gesture's centre: restart from here so the view never jumps.
          if (touches.length !== l.count) {
            last.current = { x: g.dx, y: g.dy, pinch: dist, count: touches.length };
            return;
          }
          if (two) {
            if (l.pinch > 0 && dist > 0) cb.current.onPinch(dist / l.pinch);
            l.pinch = dist;
            l.x = g.dx;
            l.y = g.dy;
            return;
          }
          cb.current.onDrag(g.dx - l.x, g.dy - l.y);
          l.x = g.dx;
          l.y = g.dy;
        },
      }),
    [],
  );

  return (
    <View style={StyleSheet.absoluteFill} {...responder.panHandlers}>
      {children}
    </View>
  );
}
