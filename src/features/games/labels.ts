import { hasMessage, translate, translateDynamic } from '../../core/i18n/translate.ts';
import { GAME_DEFINITIONS } from './games/definitions.ts';
import type { TriviaCategory } from './games/trivia/rules.ts';
import type { DriverStatus } from './games/racing/room.ts';
import { isCourse, isLevel } from './games/subway/engine/rules.ts';
import { COURSE_LABEL, LEVEL_LABEL } from './games/subway/labels.ts';
import type { RiderStatus } from './games/subway/room.ts';
import type { Headline } from './engine/headline.ts';
import type { Shelf } from './engine/shelves.ts';
import type { ChatInviteState, Outcome } from './engine/types.ts';

/** Label tables use getters so the text follows the language at the moment it is read (never at import time). */
export const SHELF_LABEL: Record<Shelf, string> = {
  get arena() { return translate('games.shelves.arena'); },
  get cards() { return translate('games.shelves.cards'); },
  get board() { return translate('games.shelves.board'); },
  get sport() { return translate('games.shelves.sport'); },
  get party() { return translate('games.shelves.party'); },
  get race() { return translate('games.shelves.race'); },
};

export const TRIVIA_CATEGORY_LABEL: Record<TriviaCategory | 'mixed', string> = {
  get mixed() { return translate('games.triviaCategories.mixed'); },
  get general() { return translate('games.triviaCategories.general'); },
  get science() { return translate('games.triviaCategories.science'); },
  get technology() { return translate('games.triviaCategories.technology'); },
  get history() { return translate('games.triviaCategories.history'); },
  get geography() { return translate('games.triviaCategories.geography'); },
  get sports() { return translate('games.triviaCategories.sports'); },
  get cinema() { return translate('games.triviaCategories.cinema'); },
  get music() { return translate('games.triviaCategories.music'); },
  get art() { return translate('games.triviaCategories.art'); },
  get entertainment() { return translate('games.triviaCategories.entertainment'); },
};

interface GameTexts {
  name: string;
  tagline: string;
  description: string;
  rules: string[];
}

const TEXTS: Record<string, () => GameTexts> = {
  trivia: () => ({
    name: translate('games.catalog.trivia.name'),
    tagline: translate('games.catalog.trivia.tagline'),
    description: translate('games.catalog.trivia.description'),
    rules: [translate('games.catalog.trivia.rule1'), translate('games.catalog.trivia.rule2'), translate('games.catalog.trivia.rule3'), translate('games.catalog.trivia.rule4')],
  }),
  word_chain: () => ({
    name: translate('games.catalog.word_chain.name'),
    tagline: translate('games.catalog.word_chain.tagline'),
    description: translate('games.catalog.word_chain.description'),
    rules: [translate('games.catalog.word_chain.rule1'), translate('games.catalog.word_chain.rule2'), translate('games.catalog.word_chain.rule3'), translate('games.catalog.word_chain.rule4')],
  }),
  subway: () => ({
    name: translate('games.catalog.subway.name'),
    tagline: translate('games.catalog.subway.tagline'),
    description: translate('games.catalog.subway.description'),
    rules: [translate('games.catalog.subway.rule1'), translate('games.catalog.subway.rule2'), translate('games.catalog.subway.rule3'), translate('games.catalog.subway.rule4')],
  }),
  racing: () => ({
    name: translate('games.catalog.racing.name'),
    tagline: translate('games.catalog.racing.tagline'),
    description: translate('games.catalog.racing.description'),
    rules: [translate('games.catalog.racing.rule1'), translate('games.catalog.racing.rule2'), translate('games.catalog.racing.rule3'), translate('games.catalog.racing.rule4')],
  }),
  memory: () => ({
    name: translate('games.catalog.memory.name'),
    tagline: translate('games.catalog.memory.tagline'),
    description: translate('games.catalog.memory.description'),
    rules: [translate('games.catalog.memory.rule1'), translate('games.catalog.memory.rule2'), translate('games.catalog.memory.rule3'), translate('games.catalog.memory.rule4')],
  }),
};

/** Referee games keep the texts of their own room settings with the game: `arcade.<id>.room.<key>` and `..._<value>`. */
const REFEREE_IDS: ReadonlySet<string> = new Set(GAME_DEFINITIONS.filter((d) => d.manifest.referee && !d.manifest.onlineOnly).map((d) => d.manifest.id));
const SHARED_SETTINGS: ReadonlySet<string> = new Set(['rounds', 'seconds', 'lang']);

/** Name, tagline, description and rules of a game, translated by id. An unknown id gets a neutral name, never raw text. */
export function gameTexts(id: string): GameTexts {
  const make = TEXTS[id];
  if (make) return make();
  if (REFEREE_IDS.has(id)) {
    const text = (key: string) => translateDynamic(`games.catalog.${id}.${key}`);
    return { name: text('name'), tagline: text('tagline'), description: text('description'), rules: ['rule1', 'rule2', 'rule3', 'rule4', 'rule5', 'rule6', 'rule7'].filter((k, i) => i < 4 || hasMessage(`games.catalog.${id}.${k}`)).map(text) };
  }
  return { name: translate('games.catalog.unknown.name'), tagline: '', description: '', rules: [] };
}

export const gameName = (id: string): string => gameTexts(id).name;

export const RIDER_STATUS_LABEL: Record<RiderStatus, string> = {
  get racing() { return translate('games.subway.status.racing'); },
  get finished() { return translate('games.subway.status.finished'); },
  get dnf() { return translate('games.subway.status.dnf'); },
  get left() { return translate('games.subway.status.left'); },
};

export const DRIVER_STATUS_LABEL: Record<DriverStatus, string> = {
  get racing() { return translate('games.racingRoom.status.racing'); },
  get finished() { return translate('games.racingRoom.status.finished'); },
  get dnf() { return translate('games.racingRoom.status.dnf'); },
  get left() { return translate('games.racingRoom.status.left'); },
};

export const OUTCOME_LABEL: Record<Outcome, string> = {
  get win() { return translate('games.results.win'); },
  get loss() { return translate('games.results.loss'); },
  get draw() { return translate('games.results.drawLabel'); },
};

/** What a chosen value means, in a sentence; only where the game has one (`arcade.<id>.room.<key>_<value>_note`). */
export function settingNote(key: string, value: string | number, gameId: string): string | null {
  const k = `arcade.${gameId}.room.${key}_${value}_note`;
  return REFEREE_IDS.has(gameId) && hasMessage(k) ? translateDynamic(k) : null;
}

/** Label of one value of a room setting (category, language, difficulty, seconds...). */
export function settingValueLabel(key: string, value: string | number, gameId?: string): string {
  if (gameId && REFEREE_IDS.has(gameId) && !SHARED_SETTINGS.has(key)) return translateDynamic(`arcade.${gameId}.room.${key}_${value}`);
  if (key === 'category' && typeof value === 'string') return TRIVIA_CATEGORY_LABEL[value as TriviaCategory | 'mixed'] ?? String(value);
  if (key === 'lang') return value === 'en' ? translate('games.settings.langEn') : translate('games.settings.langTr');
  if (key === 'difficulty' && gameId === 'subway' && isLevel(value)) return LEVEL_LABEL[value];
  if (key === 'difficulty') {
    switch (value) {
      case 'easy': return translate('games.settings.easy');
      case 'hard': return translate('games.settings.hard');
      case 'expert': return translate('games.settings.expert');
      default: return translate('games.settings.medium');
    }
  }
  if (key === 'seconds' && typeof value === 'number') return translate('games.settings.secondsValue', { count: value });
  if (key === 'course' && isCourse(value)) return COURSE_LABEL[value];
  if (key === 'track') {
    switch (value) {
      case 'coastal_highway': return translate('games.racing.tracks.coastal_highway.name');
      case 'mountain_pass': return translate('games.racing.tracks.mountain_pass.name');
      case 'neo_city': return translate('games.racing.tracks.neo_city.name');
      case 'canyon_rise': return translate('games.racing.tracks.canyon_rise.name');
      case 'desert_mirage': return translate('games.racing.tracks.desert_mirage.name');
      default: return translate('games.racing.tracks.city_night.name');
    }
  }
  if (key === 'mode') {
    switch (value) {
      case 'nitro': return translate('games.racing.modes.nitro.name');
      case 'drift': return translate('games.racing.modes.drift.name');
      default: return translate('games.racing.modes.classic.name');
    }
  }
  if (key === 'laps' && typeof value === 'number') return translate('games.racing.lapsValue', { count: value });
  return String(value);
}

export function settingLabel(key: string, gameId?: string): string {
  if (gameId && REFEREE_IDS.has(gameId) && !SHARED_SETTINGS.has(key)) return translateDynamic(`arcade.${gameId}.room.${key}`);
  switch (key) {
    case 'category': return translate('games.settings.category');
    case 'rounds': return translate('games.settings.rounds');
    case 'seconds': return translate('games.settings.seconds');
    case 'lang': return translate('games.settings.lang');
    case 'lives': return translate('games.settings.lives');
    case 'max_words': return translate('games.settings.maxWords');
    case 'difficulty': return translate('games.settings.difficulty');
    case 'course': return translate('games.settings.course');
    case 'track': return translate('games.settings.track');
    case 'laps': return translate('games.settings.laps');
    case 'mode': return translate('games.settings.mode');
    default: return key;
  }
}

/** Texts of a race room that starts by itself (autoStart): Subway speaks of riders, Racing of drivers. */
export function autoStartTexts(gameId: string): { seats: string; seatsHint: string; lobby: (seatsLeft: number) => string; quick: (seconds: number) => string } {
  if (gameId === 'racing') {
    return {
      seats: translate('games.racingRoom.create.drivers'),
      seatsHint: translate('games.racingRoom.create.driversHint'),
      lobby: (n) => (n > 0 ? translate('games.racingRoom.lobby.auto', { count: n }) : translate('games.racingRoom.lobby.full')),
      quick: (s) => (s > 0 ? translate('games.racingRoom.lobby.quick', { seconds: s }) : translate('games.racingRoom.lobby.quickNow')),
    };
  }
  return {
    seats: translate('games.subway.create.riders'),
    seatsHint: translate('games.subway.create.ridersHint'),
    lobby: (n) => (n > 0 ? translate('games.subway.lobby.auto', { count: n }) : translate('games.subway.lobby.full')),
    quick: (s) => (s > 0 ? translate('games.subway.lobby.quick', { seconds: s }) : translate('games.subway.lobby.quickNow')),
  };
}

/** Display name of a person (display name, else user name). Never invented text. */
export function personName(p: { displayName: string | null; username: string } | null | undefined): string {
  return p?.displayName || p?.username || '';
}

/** Why a game room shared in a chat cannot be joined right now (server verdict for this reader). */
export function inviteStateLabel(state: ChatInviteState): string {
  switch (state) {
    case 'full': return translate('games.chatInvite.stateFull');
    case 'in_progress': return translate('games.chatInvite.stateInProgress');
    case 'closed': return translate('games.chatInvite.stateClosed');
    case 'expired': return translate('games.chatInvite.stateExpired');
    case 'not_allowed': return translate('games.chatInvite.stateNotAllowed');
    case 'unavailable': return translate('games.chatInvite.stateUnavailable');
    case 'joined': return translate('games.chatInvite.stateJoined');
    default: return translate('games.chatInvite.stateOpen');
  }
}

/** The big words of a result page. */
export function headlineText(h: Headline, name: (id: string) => string): string {
  if (h.kind === 'draw') return translate('games.results.draw');
  if (h.kind === 'me') return translate('games.results.youWon');
  if (h.kind === 'none') return translate('games.results.title');
  return h.ids.length === 1 ? translate('games.results.won', { name: name(h.ids[0]!) }) : translate('games.results.wonMany', { name: name(h.ids[0]!), count: h.ids.length - 1 });
}
