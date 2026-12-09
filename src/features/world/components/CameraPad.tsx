import { useMemo, useRef } from 'react';
import { PanResponder, View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Icon } from '@/shared/components';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  pad: { width: 132, height: 132, borderRadius: 24, backgroundColor: t.colors.overlay, borderWidth: 2, borderColor: t.colors.border, alignItems: 'center' as const, justifyContent: 'center' as const },
});

interface CameraPadProps {
  /** Horizontal drag in radians (positive = turn the view clockwise). */
  onRotate: (deltaRad: number) => void;
  /** Pinch / vertical drag: multiplicative zoom factor for this step. */
  onZoom: (factor: number) => void;
}

/** Right-thumb camera control: drag sideways to rotate, drag up/down or pinch to zoom. */
export function CameraPad({ onRotate, onZoom }: CameraPadProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const cb = useRef({ onRotate, onZoom });
  cb.current = { onRotate, onZoom };
  const last = useRef({ x: 0, y: 0, pinch: 0 });

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          last.current = { x: 0, y: 0, pinch: 0 };
        },
        onPanResponderMove: (e, g) => {
          const touches = e.nativeEvent.touches;
          if (touches.length >= 2) {
            const d = Math.hypot(touches[0]!.pageX - touches[1]!.pageX, touches[0]!.pageY - touches[1]!.pageY);
            if (last.current.pinch > 0) cb.current.onZoom(d / last.current.pinch);
            last.current.pinch = d;
            return;
          }
          last.current.pinch = 0;
          cb.current.onRotate((g.dx - last.current.x) * 0.012);
          cb.current.onZoom(1 - (g.dy - last.current.y) * 0.004);
          last.current.x = g.dx;
          last.current.y = g.dy;
        },
      }),
    [],
  );

  return (
    <View style={styles.pad} {...responder.panHandlers} accessibilityLabel={t('multiplayer.cameraPad.cameraControlDragRotatePinch')}>
      <Icon name="move-outline" size={28} tone="muted" />
    </View>
  );
}
