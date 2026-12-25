import type { CameraBox, CameraSpace } from '../../../../shared/venue/camera.ts';

import type { LobbyPlan } from './walk.ts';

/** Furniture lower than this is looked over; what is higher keeps the camera out. */
const HIDES = 1.35;
/** What the camera of the venue rooms has to know about a hall: its inside, and the pieces that hide somebody. */
export function spaceOf(plan: LobbyPlan): CameraSpace {
  const solids: CameraBox[] = [];
  for (const b of plan.blocks) if ((b.top ?? 0) > HIDES) solids.push([b.x0, b.x1, 0, b.top!, b.z0, b.z1]);
  for (const c of plan.rounds) if ((c.top ?? 0) > HIDES) solids.push([c.x - c.r * 0.85, c.x + c.r * 0.85, 0, c.top!, c.z - c.r * 0.85, c.z + c.r * 0.85]);
  return { room: [0, plan.w, 0, plan.height, 0, plan.h], solids };
}
