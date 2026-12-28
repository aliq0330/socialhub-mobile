/**
 * The sides of a match that groups entered (docs/GAME-GROUPS.md). The server writes `plan` into the settings when the match starts: one digit for each
 * seat, 0 or 1 = the side it plays for; people sit first, in the order of the players, computers after them. It is as long as the match has seats, so a
 * closed place (three against four) is simply not there. A room without groups has no plan and the game sorts its sides as it always did.
 */
export const SIDE_MOST = 4;

export function crewPlan(settings: Readonly<Record<string, unknown>>, people: number): (0 | 1)[] | null {
  const plan = settings.plan;
  if (typeof plan !== 'string' || !/^[01]{2,8}$/.test(plan) || plan.length < people) return null;
  const sides = [...plan].map((x) => (x === '1' ? 1 : 0));
  const ones = sides.filter((x) => x === 1).length;
  return ones === 0 || ones === sides.length || ones > SIDE_MOST || sides.length - ones > SIDE_MOST ? null : sides;
}
