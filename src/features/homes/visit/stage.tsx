import { useEffect, useMemo, type ComponentProps, type ReactNode } from 'react';

import { useT } from '@/core/i18n';
import { useWorldContext, type StageView, type WorldStage } from '@/features/world';

import { HOME_VENUE } from '../engine/walk';
import { homeServiceFor } from '../services';
import { HomeWorldView } from './HomeWorldView';
import { VisitControls, VisitTools } from './VisitControls';
import { useVisitStore } from './visitStore';

const hint: StageView['onHint'] = (h) => useVisitStore.getState().hint(h.what, h.id, h.on);

/** Reads the home a room belongs to and hands its storeys to the world screen. */
function HomeHost({ room, children }: { room: ComponentProps<WorldStage['Host']>['room']; children: (view: StageView) => ReactNode }) {
  const t = useT();
  const { live, me } = useWorldContext();
  const roomId = room.room.id;
  const { info, walk, error, load, leave } = useVisitStore();
  useEffect(() => {
    void load(roomId, homeServiceFor(live, { id: me.userId, name: me.displayName }));
    return () => leave(roomId);
  }, [roomId, live, me.userId, me.displayName, load, leave]);
  const view = useMemo<StageView>(
    () => ({
      // the storeys carry seats with a height and a pose; the engine reads the rest
      building: walk ? { layouts: walk.layouts as never, levelAfter: walk.levelAfter } : null,
      error,
      subtitle: info ? t('homes.visit.of', { name: info.ownerName }) : '',
      Renderer: HomeWorldView,
      Controls: VisitControls,
      Tools: VisitTools,
      onHint: hint,
    }),
    [walk, error, info, t],
  );
  return children(view);
}

export const homeStage: WorldStage = { venueId: HOME_VENUE, Host: HomeHost };
