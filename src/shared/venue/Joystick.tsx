import { useRef, useState } from 'react';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Svg, { Circle } from 'react-native-svg';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';

import { STICK } from './hudLayout';

const KNOB = 52;
const RADIUS = (STICK - KNOB) / 2 + 6;
const MID = STICK / 2;
/** The four small dots at the rim. */
const DOTS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

/** Left-thumb virtual joystick (RULES.md C.9): a large touch target that springs back to the centre on release. `onChange`: each axis -1..1 (x right, y down). */
export function Joystick({ onChange }: { onChange: (x: number, y: number) => void }) {
  const t = useT();
  const { pad } = useTheme().colors;
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const cb = useRef(onChange);
  cb.current = onChange;

  // Native gesture recogniser, not the responder system: a second finger on the 3D view (camera) must work while this thumb holds the stick.
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onUpdate: (e) => {
      const len = Math.hypot(e.translationX, e.translationY);
      const k = len > RADIUS ? RADIUS / len : 1;
      const x = e.translationX * k;
      const y = e.translationY * k;
      setOffset({ x, y });
      cb.current(x / RADIUS, y / RADIUS);
    },
    onFinalize: () => {
      setOffset({ x: 0, y: 0 });
      cb.current(0, 0);
    },
  });

  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false} style={{ width: STICK, height: STICK, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={t('multiplayer.joystick.movementJoystick')} accessibilityRole="adjustable">
        <Svg width={STICK} height={STICK} style={{ position: 'absolute' }}>
          <Circle cx={MID} cy={MID} r={MID - 1} fill={pad.body} fillOpacity={0.72} stroke={pad.ring} strokeWidth={1.5} />
          {DOTS.map(([x, y], i) => <Circle key={i} cx={MID + x * (MID - 13)} cy={MID + y * (MID - 13)} r={2.6} fill={pad.ink} fillOpacity={0.6} />)}
        </Svg>
        <View style={{ width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: pad.knob, borderBottomWidth: 3, borderBottomColor: pad.knobEdge, transform: [{ translateX: offset.x }, { translateY: offset.y }] }} />
      </View>
    </GestureDetector>
  );
}
