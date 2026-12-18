import type { RoundEndReason } from './protocol.ts';

/** Match rules: money, round times, score. One table so the server, the client and the docs say the same thing. */
export const RULES = {
  startMoney: 800,
  maxMoney: 9000,
  winReward: 3250,
  /** Win by the bomb exploding or by defusing it. */
  objectiveWinReward: 3500,
  /** Loss bonus: base + step for each loss in a row before this one, capped. */
  lossBase: 1900,
  lossStep: 500,
  lossMax: 3400,
  /** Every attacker gets this when their team loses a round in which the bomb was planted. */
  plantTeamBonus: 800,
  plantReward: 300,
  defuseReward: 300,
  /** Seconds. */
  buyPhase: 12,
  /** Buying stays open for this long after the buy phase. */
  buyTimeAfter: 15,
  roundTime: 115,
  bombTime: 40,
  endPhase: 6,
  halfPhase: 9,
  plantTime: 3.2,
  defuseTime: 10,
  defuseKitTime: 5,
  defuseRange: 1.6,
  winRounds: 7,
  maxRounds: 12,
  /** Seconds a disconnected player keeps their place in a match. */
  reconnectGrace: 90,
  /** A team with nobody connected for this long loses the match. */
  forfeitAfter: 60,
  /** Seconds before an over match goes back to the lobby. */
  overPhase: 15,
  countdown: 5,
} as const;

/** Money for the losers of a round. `lossesBefore` = losses in a row before this one. */
export function lossReward(lossesBefore: number): number {
  return Math.min(RULES.lossMax, RULES.lossBase + RULES.lossStep * Math.max(0, lossesBefore));
}

export function winReward(why: RoundEndReason): number {
  return why === 'bomb' || why === 'defuse' ? RULES.objectiveWinReward : RULES.winReward;
}

export function addMoney(money: number, amount: number): number {
  return Math.max(0, Math.min(RULES.maxMoney, Math.round(money + amount)));
}

/** Score points for the scoreboard. */
export const SCORE = { kill: 2, assist: 1, plant: 2, defuse: 2, mvp: 0 } as const;
