import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Joystick } from './Joystick';
import type { Rect } from './keys';
import type { KeyDesk } from './useKeyPlaces';

/** One key where the player put it. Lies in a view that fills the screen. */
export function KeySpot({ at, children }: { at: Rect | undefined; children: ReactNode }) {
  return at ? <View pointerEvents="box-none" style={{ position: 'absolute', left: at.x, top: at.y, width: at.w, height: at.h }}>{children}</View> : null;
}

/** The stick where the player put it. */
export function StickSpot({ desk, fixed, half, label, onChange }: { desk: KeyDesk; fixed: boolean; half?: boolean; label: string; onChange(x: number, y: number): void }) {
  if (!desk.stick) return null;
  const { size, area, rest } = desk.stick;
  return <KeySpot at={area}><Joystick size={size} area={area} rest={rest} fixed={fixed} half={half} label={label} onChange={onChange} /></KeySpot>;
}
