import { translate } from '../../../../core/i18n/translate.ts';
import type { CourseId, LevelId, RiderId } from './engine/rules.ts';
import type { CueId } from './engine/session.ts';
import type { FallReason } from './engine/sim.ts';

/** Label tables use getters so the text follows the language at the moment it is read (never at import time). */
export const COURSE_LABEL: Record<CourseId, string> = {
  get reef() { return translate('games.solo.subway.courses.reef.name'); },
  get canyon() { return translate('games.solo.subway.courses.canyon.name'); },
  get bosphorus() { return translate('games.solo.subway.courses.bosphorus.name'); },
  get glacier() { return translate('games.solo.subway.courses.glacier.name'); },
  get volcano() { return translate('games.solo.subway.courses.volcano.name'); },
};
export const COURSE_PLACE: Record<CourseId, string> = {
  get reef() { return translate('games.solo.subway.courses.reef.place'); },
  get canyon() { return translate('games.solo.subway.courses.canyon.place'); },
  get bosphorus() { return translate('games.solo.subway.courses.bosphorus.place'); },
  get glacier() { return translate('games.solo.subway.courses.glacier.place'); },
  get volcano() { return translate('games.solo.subway.courses.volcano.place'); },
};
export const LEVEL_LABEL: Record<LevelId, string> = {
  get easy() { return translate('arcade.kit.level_easy'); },
  get medium() { return translate('arcade.kit.level_medium'); },
  get hard() { return translate('arcade.kit.level_hard'); },
};
export const RIDER_LABEL: Record<RiderId, string> = {
  get meltem() { return translate('games.solo.subway.riders.meltem.name'); },
  get poyraz() { return translate('games.solo.subway.riders.poyraz.name'); },
  get lodos() { return translate('games.solo.subway.riders.lodos.name'); },
  get karayel() { return translate('games.solo.subway.riders.karayel.name'); },
  get imbat() { return translate('games.solo.subway.riders.imbat.name'); },
};
export const RIDER_LINE: Record<RiderId, string> = {
  get meltem() { return translate('games.solo.subway.riders.meltem.line'); },
  get poyraz() { return translate('games.solo.subway.riders.poyraz.line'); },
  get lodos() { return translate('games.solo.subway.riders.lodos.line'); },
  get karayel() { return translate('games.solo.subway.riders.karayel.line'); },
  get imbat() { return translate('games.solo.subway.riders.imbat.line'); },
};

export const CUE_LABEL: Record<CueId, string> = {
  get left() { return translate('games.solo.subway.cue.left'); },
  get right() { return translate('games.solo.subway.cue.right'); },
  get around() { return translate('games.solo.subway.cue.around'); },
  get jump() { return translate('games.solo.subway.cue.jump'); },
  get lean() { return translate('games.solo.subway.cue.lean'); },
  get leanLeft() { return translate('games.solo.subway.cue.leanLeft'); },
  get leanRight() { return translate('games.solo.subway.cue.leanRight'); },
  get turbo() { return translate('games.solo.subway.cue.turbo'); },
};

/** The tip shown after a run ended early, by what the last fall was about. */
export const FALL_HINT: Record<FallReason, string> = {
  get gap() { return translate('games.solo.subway.result.hint.gap'); },
  get wall() { return translate('games.solo.subway.result.hint.wall'); },
  get pillar() { return translate('games.solo.subway.result.hint.pillar'); },
  get hurdle() { return translate('games.solo.subway.result.hint.hurdle'); },
  get blade() { return translate('games.solo.subway.result.hint.blade'); },
  get edge() { return translate('games.solo.subway.result.hint.edge'); },
};
