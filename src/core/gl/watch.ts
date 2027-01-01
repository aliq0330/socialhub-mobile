import { track } from '../analytics';

import { openLiveView } from './liveViews';
import { chipWord } from './phone';
import { knownChip, knownPhoneClass } from './phoneMemory';
import { createSmoothness, type Smoothness } from './smoothness';

/** What a view says about itself; asked for only when the numbers are sent. */
export interface ViewState {
  /** The level the picture is drawn at ('low', 'fine' ...). */
  level: string;
  /** The level was chosen by the app, not by the person. */
  auto: boolean;
  /** Pictures a second the view tries to reach. */
  want: number;
  /** Steps the picture went down while running. */
  eased?: number;
}

/**
 * Tells how smoothly one 3D view runs on which phone (`perf_sample`, docs/ANALYTICS_SPECIFICATION.md): after a minute, then every five, and
 * when it closes. The staff panel shows the sums ("3D performance"). Nothing is sent when the person does not share usage data.
 */
export function watchView(area: string, state: () => ViewState) {
  const count = createSmoothness();
  const begun = Date.now();
  const live = openLiveView(area, () => state().level);
  let load = 0;
  const send = (s: Smoothness | null) => {
    if (!s) return;
    const { level, auto, want, eased } = state();
    track('perf_sample', { area, ...s, load, chip: chipWord(knownChip()) || 'unknown', phone: knownPhoneClass() ?? 'unknown', level, auto, want, eased: eased ?? 0 }); // i18n-ignore: event values
  };
  return {
    /** The first picture is there: how long the person waited for it. */
    ready() {
      load ||= Date.now() - begun;
    },
    frame(ms: number) {
      live.frame(ms);
      send(count.frame(ms));
    },
    close() {
      live.close();
      send(count.rest());
    },
  };
}
export type ViewWatch = ReturnType<typeof watchView>;
