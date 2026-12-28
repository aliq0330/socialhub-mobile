/** One building in detail: its bell panel, who may live there and what was agreed. Pure. */
import { BALCONIES, basis, kindOf, leaveWhyOf, list, MOST_FLOORS, num, obj, text, WINDOWS, type Building, type LeaveWhy } from './buildings.ts';
import { neighboursOf, type Neighbour } from './land.ts';

export interface Flat extends Neighbour {
  floor: number;
  balcony: number;
  windows: number;
  /** Since when they have the floor, as the server writes it; a vote names it. Empty for somebody who does not live here. */
  since: string;
  /** The day this person has to leave, and why. */
  leaveAt: string | null;
  leaveWhy: LeaveWhy;
  votes: number;
  voted: boolean;
}
export interface Applicant {
  person: { id: string; name: string; username: string; avatarUrl: string | null };
  kind: 'invite' | 'ask';
  ok: boolean;
  /** The floor there would be for this person; null = no room left. */
  floor: number | null;
}
/** A building with everything I may know about it. */
export interface BuildingDetail extends Omit<Building, 'flats'> {
  ownName: string | null;
  membersOnly: boolean;
  liveHere: boolean;
  manage: boolean;
  managerFloor: number | null;
  flats: readonly Flat[];
  votesNeeded: number;
  /** Could I live here? Never says why not. */
  open: boolean;
  full: boolean;
  offer: { floor: number; fresh: boolean; cost: number } | null;
  /** What was agreed about me so far. `ok`: the manager has said yes. */
  deal: { kind: 'invite' | 'ask'; ok: boolean } | null;
  deals: readonly Applicant[];
  /** For the manager of a community's building: my friends who are members; only they can be invited. null = everybody can. */
  clubFriends: ReadonlySet<string> | null;
}

export function buildingDetailOf(v: unknown): BuildingDetail | null {
  const r = obj(v);
  if (typeof r.id !== 'string' || typeof r.area !== 'string') return null;
  const [offer, deal] = [obj(r.offer), obj(r.deal)];
  const flats = list(r.flats).map(obj);
  return {
    ...basis(r),
    ownName: text(r.own_name),
    membersOnly: r.members_only === true,
    liveHere: r.live_here === true,
    manage: r.manage === true,
    managerFloor: typeof r.manager_floor === 'number' ? r.manager_floor : null,
    flats: neighboursOf(flats).map((n, i) => ({
      ...n,
      floor: num(flats[i]!.floor, MOST_FLOORS - 1),
      balcony: num(flats[i]!.balcony, BALCONIES.length - 1),
      windows: num(flats[i]!.windows, WINDOWS.length - 1),
      since: text(flats[i]!.since) ?? '',
      leaveAt: text(flats[i]!.leave_at),
      leaveWhy: leaveWhyOf(flats[i]!.leave_why),
      votes: num(flats[i]!.votes, MOST_FLOORS),
      voted: flats[i]!.voted === true,
    })),
    votesNeeded: num(r.votes_needed, MOST_FLOORS),
    open: r.open === true,
    full: r.full === true,
    offer: typeof offer.floor === 'number' ? { floor: offer.floor, fresh: offer.new === true, cost: num(offer.cost, 1e9) } : null,
    deal: typeof deal.kind === 'string' ? { kind: kindOf(deal.kind), ok: deal.ok === true } : null,
    clubFriends: Array.isArray(r.club_friends) ? new Set(r.club_friends.filter((x): x is string => typeof x === 'string')) : null,
    deals: list(r.deals).map(obj).filter((d) => typeof obj(d.person).id === 'string').map((d) => {
      const p = obj(d.person);
      return { person: { id: String(p.id), name: text(p.display_name) ?? text(p.username) ?? '', username: text(p.username) ?? '', avatarUrl: text(p.avatar_url) }, kind: kindOf(d.kind), ok: d.ok === true, floor: typeof d.floor === 'number' ? d.floor : null };
    }),
  };
}

/** The bell panel from the roof down to the street: every floor, also the empty ones. */
export function panelOf(b: Pick<BuildingDetail, 'floors' | 'flats'>): { floor: number; flat: Flat | null }[] {
  return Array.from({ length: b.floors }, (_, i) => b.floors - 1 - i).map((floor) => ({ floor, flat: b.flats.find((f) => f.floor === floor) ?? null }));
}
