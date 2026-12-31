import { guessed, type Pace } from '../../../referee/pace.ts';
import { RuleError, shuffled } from '../../../referee/types.ts';
import type { BotLevel, RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';

import { CARDS_EN } from './cards.en.ts';
import { CARDS_TR } from './cards.tr.ts';
import { foul, hits, latin, words, type Lang } from './judge.ts';
import { ALL, OPEN, talkOf } from '../../../../voice/public.ts';
import { crewPlan } from '../../../kit/crew.ts';

/**
 * Yasak Kelime: two teams. One describes a word in writing without five forbidden words, the own team guesses; the referee finds every
 * forbidden word, with its endings, too. When the time is up the other team gets twelve seconds to steal the open word.
 */
export const READY_MS = 9_000;
export const STEAL_MS = 12_000;
export const RECAP_MS = 7_000;
export const PASSES = 3;
export const MAX_CLUE = 90;
export const MAX_GUESS = 32;
/** So many guesses may follow each other at once, then one every GUESS_GAP_MS. */
export const GUESSES = 6;
export const GUESS_GAP_MS = 1500;
const ASLEEP = 4;

export interface Card { word: string; banned: readonly string[]; hints: readonly string[]; level: number }
const read = (list: string): Card[] => list.trim().split('\n').map((l) => { const [word, banned, hints, level] = l.split('|') as [string, string, string, string]; return { word, banned: banned.split(','), hints: hints.split(';'), level: Number(level) }; });
export const CARDS: Readonly<Record<Lang, readonly Card[]>> = { tr: read(CARDS_TR), en: read(CARDS_EN) };

export interface TalkEvent { seq: number; kind: 'turn' | 'go' | 'clue' | 'guess' | 'found' | 'foul' | 'pass' | 'steal' | 'stolen' | 'end'; by: string; text?: string; /** The word of the card that ended. */ word?: string }
export interface Played { word: string; how: 'found' | 'foul' | 'pass' | 'stolen' | 'open'; by: string }
export interface State {
  players: string[];
  teams: [string[], string[]];
  lang: Lang;
  level: string;
  laps: number;
  seconds: number;
  /** Turns of the whole match, and the one that runs (0 = first). */
  turns: number;
  turn: number;
  speaker: string;
  phase: 'ready' | 'play' | 'steal' | 'recap' | 'done';
  until: number;
  card: number;
  /** How many clues the open card has had. */
  clues: number;
  passes: number;
  order: number[];
  next: number;
  points: [number, number];
  played: Played[];
  explained: Record<string, number>;
  found: Record<string, number>;
  spoke: [number, number];
  gone: string[];
  silent: number;
  /** How fast each of them guesses (`referee/pace.ts`). */
  pace?: Pace;
  busy: boolean;
  log: TalkEvent[];
  seq: number;
}
export interface View extends Omit<State, 'order' | 'next' | 'card' | 'silent' | 'busy' | 'pace'> { team: 0 | 1; card: { word: string; banned: readonly string[] } | null; /** Number of the card in the match. */ number: number }

export const teamOf = (s: Pick<State, 'teams'>, p: string): 0 | 1 => (s.teams[0].includes(p) ? 0 : 1);
const log = (s: State, e: Omit<TalkEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-36) });
const live = (s: State, team: 0 | 1): string[] => s.teams[team].filter((p) => !s.gone.includes(p));

const step = (s: State, event: string): Step<State> => ({
  state: s, phase: s.phase, round: Math.min(s.turns, s.turn + 1), scores: Object.fromEntries(s.players.map((p) => [p, s.points[teamOf(s, p)]])),
  winners: s.points[0] === s.points[1] ? undefined : s.teams[s.points[0] > s.points[1] ? 0 : 1], event, done: s.phase === 'done', deadline: s.phase === 'done' ? null : s.until,
});

function open(s: State, ctx: RefereeContext): State {
  let { order, next } = s;
  if (next >= order.length) { order = shuffled(order, ctx.rand); next = 0; }
  return { ...s, order, card: order[next]!, next: next + 1, clues: 0 };
}
function begin(s: State, turn: number, ctx: RefereeContext): State {
  if (turn >= s.turns || s.silent >= ASLEEP) return { ...s, phase: 'done' };
  const team = (turn % 2) as 0 | 1;
  const mates = live(s, team);
  const speaker = mates[s.spoke[team] % mates.length]!;
  const spoke: [number, number] = team === 0 ? [s.spoke[0] + 1, s.spoke[1]] : [s.spoke[0], s.spoke[1] + 1];
  return log({ ...open(s, ctx), turn, speaker, spoke, phase: 'ready', until: ctx.now + READY_MS, passes: PASSES, played: [], busy: false }, { kind: 'turn', by: speaker });
}
const go = (s: State, ctx: RefereeContext): State => log({ ...s, phase: 'play', until: ctx.now + s.seconds * 1000 }, { kind: 'go', by: s.speaker });
const recap = (s: State, ctx: RefereeContext): State => log({ ...s, phase: 'recap', until: ctx.now + RECAP_MS, silent: s.busy ? 0 : s.silent + 1 }, { kind: 'end', by: s.speaker });
const point = (s: State, team: 0 | 1, n: number): [number, number] => { const p: [number, number] = [...s.points]; p[team] = Math.max(0, p[team] + n); return p; };
const wordNow = (s: State): Card => CARDS[s.lang][s.card]!;
const text = (raw: unknown, max: number): string => {
  if (typeof raw !== 'string') throw new RuleError('invalid_action');
  const x = raw.replace(/\s+/g, ' ').trim().slice(0, max);
  if (words(x).length === 0) throw new RuleError('invalid_action');
  return x;
};
const plus = (m: Record<string, number>, p: string) => ({ ...m, [p]: m[p]! + 1 });

export const forbiddenEngine: RefereeGame<State> = {
  id: 'forbidden',

  init(players, settings: Settings, ctx) {
    const mixed = shuffled(players, ctx.rand);
    // two groups stay as they came, as long as both have somebody to explain and somebody to guess
    const plan = crewPlan(settings, players.length);
    const side = (n: number): string[] => (plan ? mixed.filter((p) => plan[players.indexOf(p)] === n) : mixed.filter((_, i) => i % 2 === n));
    const planned: [string[], string[]] = [side(0), side(1)];
    const teams: [string[], string[]] = planned.every((x) => x.length >= 2) ? planned : [mixed.filter((_, i) => i % 2 === 0), mixed.filter((_, i) => i % 2 === 1)];
    const lang: Lang = settings.lang === 'en' ? 'en' : 'tr';
    const level = String(settings.words ?? 'mixed');
    const laps = [1, 2, 3].includes(Number(settings.laps)) ? Number(settings.laps) : 1;
    const zero = () => Object.fromEntries(players.map((p) => [p, 0])) as Record<string, number>;
    const deck = CARDS[lang].map((_, i) => i).filter((i) => level === 'mixed' || CARDS[lang][i]!.level === (level === 'hard' ? 2 : 1));
    const s: State = {
      players: [...players], teams, lang, level, laps, seconds: Number(settings.seconds) || 75, turns: 2 * laps * Math.max(teams[0].length, teams[1].length), turn: 0, speaker: mixed[0]!, phase: 'ready', until: ctx.now, card: 0, clues: 0, passes: PASSES,
      order: shuffled(deck, ctx.rand), next: 0, points: [0, 0], played: [], explained: zero(), found: zero(), spoke: [0, 0], gone: [], silent: 0, busy: false, log: [], seq: 0,
    };
    return step(begin(s, 0, ctx), 'TURN');
  },

  act(s, actor, a, ctx) {
    if (!s.players.includes(actor) || s.gone.includes(actor)) throw new RuleError('wrong_phase');
    const mine = teamOf(s, actor);
    const team = teamOf(s, s.speaker);
    if (a.type === 'go') {
      if (s.phase !== 'ready') throw new RuleError('wrong_phase');
      if (actor !== s.speaker) throw new RuleError('not_your_turn');
      return step(go(s, ctx), 'BEGIN');
    }
    if (a.type === 'clue') {
      if (s.phase !== 'play') throw new RuleError('wrong_phase');
      if (actor !== s.speaker) throw new RuleError('not_your_turn');
      const clue = text(a.text, MAX_CLUE);
      if (!latin(clue)) throw new RuleError('invalid_action');
      const { word, banned } = wordNow(s);
      const bad = foul(clue, word, banned, s.lang);
      if (bad === null) return step(log({ ...s, clues: s.clues + 1, busy: true }, { kind: 'clue', by: actor, text: clue }), 'CLUE');
      const n = log({ ...s, busy: true, points: point(s, team, -1), played: [...s.played, { word, how: 'foul', by: actor }] }, { kind: 'foul', by: actor, text: bad, word });
      return step(open(n, ctx), 'FOUL');
    }
    if (a.type === 'pass') {
      if (s.phase !== 'play') throw new RuleError('wrong_phase');
      if (actor !== s.speaker) throw new RuleError('not_your_turn');
      if (s.passes <= 0) throw new RuleError('illegal_move');
      const { word } = wordNow(s);
      return step(open(log({ ...s, busy: true, passes: s.passes - 1, played: [...s.played, { word, how: 'pass', by: actor }] }, { kind: 'pass', by: actor, word }), ctx), 'PASS');
    }
    if (a.type !== 'guess') throw new RuleError('invalid_action');
    const { word } = wordNow(s);
    if (s.phase === 'play' ? mine !== team || actor === s.speaker : s.phase !== 'steal' || mine === team) throw new RuleError(s.phase === 'play' || s.phase === 'steal' ? 'not_your_turn' : 'wrong_phase');
    const guess = text(a.text, MAX_GUESS);
    // One guess is one thing, not a list of everything it could be.
    if (words(guess).length > words(word).length + 2) throw new RuleError('one_guess');
    s = { ...s, pace: guessed(s.pace, actor, ctx.now, GUESSES, GUESS_GAP_MS) };
    // Nothing was said about this card yet.
    if (!hits(guess, word, s.lang) || s.clues === 0) return step(log(s, { kind: 'guess', by: actor, text: guess }), 'GUESS');
    const n: State = { ...s, busy: true, points: point(s, mine, 1), found: plus(s.found, actor) };
    if (s.phase === 'steal') return step(recap(log({ ...n, played: [...n.played, { word, how: 'stolen', by: actor }] }, { kind: 'stolen', by: actor, word }), ctx), 'STOLEN');
    return step(open(log({ ...n, explained: plus(n.explained, s.speaker), played: [...n.played, { word, how: 'found', by: actor }] }, { kind: 'found', by: actor, word }), ctx), 'FOUND');
  },

  timeout(s, ctx) {
    if (s.phase === 'ready') return step(go(s, ctx), 'BEGIN');
    // Only a word somebody has heard about can be stolen.
    if (s.phase === 'play' && s.clues > 0) return step(log({ ...s, phase: 'steal', until: ctx.now + STEAL_MS }, { kind: 'steal', by: s.speaker }), 'STEAL');
    if (s.phase === 'play' || s.phase === 'steal') return step(recap({ ...s, played: [...s.played, { word: wordNow(s).word, how: 'open', by: s.speaker }] }, ctx), 'END');
    const n = begin(s, s.turn + 1, ctx);
    return step(n, n.phase === 'done' ? 'FINISHED' : 'TURN');
  },

  leave(s, actor, ctx) {
    let n: State = { ...s, gone: [...s.gone, actor] };
    const short = teamOf(n, actor);
    const other = (1 - short) as 0 | 1;
    if (live(n, short).length < 2) {
      // A big team lends somebody; otherwise the match ends as it stands.
      const lend = live(n, other).filter((p) => p !== n.speaker);
      if (live(n, other).length < 3) return step({ ...n, phase: 'done' }, 'PLAYER_OUT');
      const who = lend.at(-1)!;
      const teams: [string[], string[]] = [n.teams[0].filter((p) => p !== who), n.teams[1].filter((p) => p !== who)];
      teams[short].push(who);
      n = { ...n, teams };
    }
    if (actor === s.speaker && (s.phase === 'ready' || s.phase === 'play')) return step(recap(n, ctx), 'PLAYER_OUT');
    return step(n, 'PLAYER_OUT');
  },

  // The clues are written, because the referee reads them: whoever describes cannot be heard until the turn is over.
  talk: (s) => talkOf(s.players, (p) => (p === s.speaker && (s.phase === 'ready' || s.phase === 'play' || s.phase === 'steal') ? { say: null, hear: [ALL], note: 'describing' } : OPEN)),
  view({ order: _o, next, card, silent: _s, busy: _b, pace: _p, ...s }, viewer): View {
    const c = CARDS[s.lang][card]!;
    return { ...s, team: teamOf(s, s.speaker), number: next, card: viewer !== null && viewer === s.speaker && (s.phase === 'play' || s.phase === 'steal' || s.phase === 'ready') ? { word: c.word, banned: c.banned } : null };
  },

  think(raw, me, level, rand) {
    const v = raw as View;
    if (v.phase === 'ready') return 2500 + rand() * 1500;
    const slow = level === 'easy' ? 1.35 : level === 'medium' ? 1 : 0.75;
    return (v.speaker === me ? 4600 : 3000 + (v.log.at(-1)?.by === me ? 1800 : 0)) * slow + rand() * 2600;
  },

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    if (v.gone.includes(me) || !v.players.includes(me)) return null;
    if (v.speaker === me) {
      if (v.phase === 'ready') return { type: 'go' };
      if (v.phase !== 'play' || !v.card) return null;
      const said = v.log.slice(sinceCard(v)).filter((e) => e.kind === 'clue').map((e) => e.text);
      const hint = CARDS[v.lang].find((c) => c.word === v.card!.word)!.hints.find((h) => !said.includes(h));
      if (hint) return { type: 'clue', text: hint };
      // Everything is said: a little time to think, then the next card.
      return v.passes > 0 && rand() < 0.45 ? { type: 'pass' } : null;
    }
    const mine = teamOf(v, me) === v.team;
    if (!(v.phase === 'play' && mine) && !(v.phase === 'steal' && !mine)) return null;
    const from = v.log.slice(sinceCard(v));
    const clues = from.filter((e) => e.kind === 'clue').map((e) => e.text!);
    if (clues.length === 0) return null;
    const tried = new Set(from.filter((e) => e.kind === 'guess').map((e) => words(e.text!).join('')));
    const list = rank(clues, v.lang).filter((c) => !tried.has(words(c.word).join('')) && !v.played.some((p) => p.word === c.word));
    if (list.length === 0) return null;
    const sure = (level === 'easy' ? 0.16 : level === 'medium' ? 0.32 : 0.5) + clues.length * 0.1;
    const pick = rand() < sure ? list[0]! : list[1 + Math.floor(rand() * rand() * Math.min(12, list.length - 1))] ?? list[0]!;
    return { type: 'guess', text: pick.word };
  },
};

/** Where the talk about the open card begins in the log. */
export const sinceCard = (v: Pick<View, 'log'>): number => v.log.findLastIndex((e) => e.kind === 'found' || e.kind === 'foul' || e.kind === 'pass' || e.kind === 'go' || e.kind === 'turn') + 1;

const LITTLE = new Set('bir bu da de ile ve icin gibi cok en ya o ne ki mi bunu bunun onu onun olur var vardir yok hep her daha sonra icinde ustunde the a an of it in on is to and with you your for at his her he she they that this do not one has have from by are was were be as'.split(' '));
const stem = (w: string): string => w.slice(0, 5);
const BAGS = new Map<Lang, { card: Card; bag: Set<string> }[]>();
const RARE = new Map<Lang, Map<string, number>>();
/** What a computer thinks of when it reads clues: the cards whose own words come closest. */
export function rank(clues: readonly string[], lang: Lang): Card[] {
  let bags = BAGS.get(lang);
  if (!bags) {
    bags = CARDS[lang].map((card) => ({ card, bag: new Set([...card.hints, ...card.banned, card.word].flatMap(words).filter((w) => !LITTLE.has(w)).map(stem)) }));
    const n = new Map<string, number>();
    for (const b of bags) for (const w of b.bag) n.set(w, (n.get(w) ?? 0) + 1);
    BAGS.set(lang, bags);
    RARE.set(lang, n);
  }
  const rare = RARE.get(lang)!;
  const said = [...new Set(clues.flatMap(words).filter((w) => !LITTLE.has(w)).map(stem))];
  const score = (bag: Set<string>) => said.reduce((a, w) => a + (bag.has(w) ? 1 / (rare.get(w) ?? 1) : 0), 0);
  return bags.map(({ card, bag }) => ({ card, r: score(bag) })).filter((x) => x.r > 0).sort((a, b) => b.r - a.r).map((x) => x.card);
}
export type { BotLevel };
