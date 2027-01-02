import { track } from '../analytics';

import { openLiveView } from './liveViews';
import { chipWord } from './phone';
import { knownChip, knownPhoneClass } from './phoneMemory';
import { keepRecord, tidyRecords } from './records';
import { createSmoothness, type Smoothness } from './smoothness';
import { createRecord, type Parts } from './spent';

/** Shorter looks are not kept on the phone; a running one is written down again after so many seconds. */
const LEAST_S = 5;
const AGAIN_S = 30;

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
 * The phone itself keeps its last looks with the parts of their slow pictures (`records.ts`), which are never sent.
 */
export function watchView(area: string, state: () => ViewState) {
  const count = createSmoothness();
  const begun = Date.now();
  const live = openLiveView(area, () => state().level);
  const record = createRecord(area, begun);
  let written = 0;
  const write = () => {
    written = record.seconds();
    const { want, level } = state();
    return keepRecord(record.take(want, level, load));
  };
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
    frame(ms: number, want?: number, parts?: Omit<Parts, 'rest'>) {
      live.frame(ms);
      record.frame(ms, want ?? state().want, parts);
      if (record.seconds() - written >= AGAIN_S) void write();
      send(count.frame(ms));
    },
    close() {
      live.close();
      if (record.seconds() >= LEAST_S) void write().then(tidyRecords);
      send(count.rest());
    },
  };
}
export type ViewWatch = ReturnType<typeof watchView>;
