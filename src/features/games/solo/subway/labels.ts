import { translate } from '../../../../core/i18n/translate.ts';
import type { CueId } from './engine/session.ts';
import type { FailReason } from './engine/sim.ts';

/** Label tables use getters so the text follows the language at the moment it is read (never at import time). */
export const CUE_LABEL: Record<CueId, string> = {
  get right() { return translate('games.solo.subway.cue.right'); },
  get left() { return translate('games.solo.subway.cue.left'); },
  get gap() { return translate('games.solo.subway.cue.gap'); },
  get jump() { return translate('games.solo.subway.cue.jump'); },
  get sideOrFlip() { return translate('games.solo.subway.cue.sideOrFlip'); },
  get holdUnder() { return translate('games.solo.subway.cue.holdUnder'); },
  get flipUp() { return translate('games.solo.subway.cue.flipUp'); },
  get holdAbove() { return translate('games.solo.subway.cue.holdAbove'); },
  get flip() { return translate('games.solo.subway.cue.flip'); },
  get hold() { return translate('games.solo.subway.cue.hold'); },
  get release() { return translate('games.solo.subway.cue.release'); },
};

/** The tip shown after a run ended early, by the reason it ended. */
export const FAIL_HINT: Record<FailReason, string> = {
  get gap() { return translate('games.solo.subway.result.hint.gap'); },
  get ram() { return translate('games.solo.subway.result.hint.ram'); },
  get blade() { return translate('games.solo.subway.result.hint.blade'); },
  get edge() { return translate('games.solo.subway.result.hint.edge'); },
  get fall() { return translate('games.solo.subway.result.hint.fall'); },
};
