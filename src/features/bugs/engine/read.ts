/** Server JSON (and the facts a phone sent: untrusted) -> typed rows. A missing or unknown field gets a safe default. Pure. */
import { readMarks } from './marks.ts';
import { REASONS, STATUSES, type BugInfo, type BugPage, type BugRow, type Person } from './types.ts';

type J = Record<string, unknown>;
const obj = (v: unknown): J => (v && typeof v === 'object' && !Array.isArray(v) ? (v as J) : {});
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const text = (v: unknown, most = 120): string | null => (typeof v === 'string' && v !== '' ? v.slice(0, most) : null);
const bool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);
const one = <T extends string>(list: readonly T[], v: unknown): T | null => (list.includes(v as T) ? (v as T) : null);

export function readInfo(raw: unknown): BugInfo {
  const i = obj(raw);
  const [page, picture, phone, battery, net, app] = [i.page, i.picture, i.phone, i.battery, i.net, i.app].map(obj) as [J, J, J, J, J, J];
  return {
    at: text(i.at) ?? '',
    page: { route: text(page.route) ?? '/', before: text(page.before), seconds: num(page.seconds), kind: one(['game', 'venue'] as const, page.kind), id: text(page.id, 40), room: text(page.room, 40), people: num(page.people), state: text(page.state, 40) },
    picture: { fps: num(picture.fps), average: num(picture.average), lowest: num(picture.lowest), stops: num(picture.stops), level: text(picture.level, 20) },
    phone: { model: text(phone.model, 60), system: text(phone.system, 60), chip: text(phone.chip, 60), memoryMb: num(phone.memoryMb), freeMb: num(phone.freeMb), width: num(phone.width), height: num(phone.height), scale: num(phone.scale) },
    battery: { level: num(battery.level), charging: bool(battery.charging), saving: bool(battery.saving) },
    net: { type: one(['wifi', 'mobile', 'none', 'other'] as const, net.type), ping: num(net.ping), online: bool(net.online) },
    app: { version: text(app.version, 40), update: text(app.update, 60), updatedAt: text(app.updatedAt, 40), language: text(app.language, 10), theme: one(['dark', 'light'] as const, app.theme), text: num(app.text) },
    steps: (Array.isArray(i.steps) ? i.steps : []).slice(-20).map(obj).flatMap((s) => (num(s.at) !== null && text(s.kind) ? [{ at: num(s.at)!, kind: text(s.kind, 20)!, text: text(s.text, 160), of: text(s.of, 40) }] : [])),
  };
}

const person = (v: unknown): Person | null => {
  const p = obj(v);
  return typeof p.id === 'string' ? { id: p.id, username: text(p.username), displayName: text(p.display_name), avatarUrl: text(p.avatar_url, 500) } : null;
};

export function readBug(raw: unknown): BugRow {
  const r = obj(raw);
  return {
    id: text(r.id) ?? '', reason: one(REASONS, r.reason) ?? 'other', note: text(r.note, 500), status: one(STATUSES, r.status) ?? 'new', createdAt: text(r.created_at) ?? '',
    reporter: person(r.reporter), image: text(r.image, 200), marks: readMarks(r.marks), info: readInfo(r.info),
  };
}
export function readPage(raw: unknown): BugPage {
  const r = obj(raw);
  const c = obj(r.counts);
  return { items: (Array.isArray(r.items) ? r.items : []).map(readBug).filter((b) => b.id !== ''), counts: { new: num(c.new) ?? 0, looking: num(c.looking) ?? 0, fixed: num(c.fixed) ?? 0 } };
}

/** Numbers that stand out on the page: the staff sees at a glance what was wrong. */
export const looksBad = (i: BugInfo) => ({
  fps: i.picture.fps !== null && i.picture.fps < 40,
  battery: i.battery.level !== null && i.battery.level < 0.2 && i.battery.charging !== true,
  stops: i.picture.stops !== null && i.picture.stops > 2,
  ping: (i.net.ping !== null && i.net.ping > 200) || i.net.online === false,
});
