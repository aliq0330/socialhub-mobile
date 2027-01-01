import { LANGUAGE_NAMES, formatDate, formatNumber, formatPercent, formatTime, isLanguage, useT, useTDynamic } from '@/core/i18n';

import { pageKey } from '../engine/pages';
import { looksBad } from '../engine/read';
import { REASONS, type BugInfo } from '../engine/types';

export interface Fact { label: string; value: string; bad?: boolean }

/** Names and numbers of a report in the reader's language. What could not be read says so. */
export function useFacts() {
  const t = useT();
  const td = useTDynamic();
  const unknown = t('bugs.facts.unknown');
  const num = (n: number | null, as: (s: string) => string = (s) => s) => (n === null ? unknown : as(formatNumber(n, { maximumFractionDigits: 1 })));
  const yes = (b: boolean | null) => (b === null ? unknown : b ? t('bugs.facts.yes') : t('bugs.facts.no'));
  const room = (mb: number | null) => (mb === null ? unknown : mb >= 1024 ? t('bugs.facts.gb', { n: formatNumber(mb / 1024, { maximumFractionDigits: 1 }) }) : t('bugs.facts.mb', { n: formatNumber(mb) }));
  const long = (s: number | null) => (s === null ? unknown : s < 60 ? t('bugs.facts.seconds', { n: formatNumber(s) }) : t('bugs.facts.minutes', { n: formatNumber(Math.floor(s / 60)) }));
  const page = (route: string) => {
    const key = pageKey(route);
    return key ? t(key as 'navigation.tabs.home') : route;
  };
  /** A game or a venue by its id. */
  const named = (id: string | null) => (id ? td(`rewards.scopes.${id}`, td(`venues.definitions.${id}.name`, id)) : null);
  const place = (i: BugInfo) => [named(i.page.id), page(i.page.route)].filter((x, n, all) => x && all.indexOf(x) === n).join(' · ');

  const groups = (i: BugInfo): { title: string; facts: Fact[] }[] => {
    const bad = looksBad(i);
    const f = (key: string) => t(`bugs.facts.${key}` as 'bugs.facts.place');
    const scene = i.picture.average !== null;
    return [
      { title: f('page'), facts: [
        { label: f('place'), value: place(i) },
        ...(i.page.room ? [{ label: f('room'), value: i.page.room.slice(0, 8) }] : []),
        ...(i.page.people !== null ? [{ label: f('people'), value: num(i.page.people) }] : []),
        ...(i.page.state ? [{ label: f('state'), value: td(`bugs.states.${i.page.state}`, i.page.state) }] : []),
        { label: f('stay'), value: long(i.page.seconds) },
        { label: f('before'), value: i.page.before ? page(i.page.before) : unknown },
      ] },
      { title: f('picture'), facts: [
        { label: f('fps'), value: num(i.picture.fps), bad: bad.fps },
        ...(scene ? [{ label: f('average'), value: num(i.picture.average) }, { label: f('lowest'), value: num(i.picture.lowest) }, { label: f('stops'), value: num(i.picture.stops), bad: bad.stops }] : []),
        ...(i.picture.level ? [{ label: f('level'), value: td(`moderation.admin.perf.levels.${i.picture.level}`, i.picture.level) }] : []),
      ] },
      { title: f('phone'), facts: [
        { label: f('model'), value: i.phone.model ?? unknown }, { label: f('system'), value: i.phone.system ?? unknown }, { label: f('chip'), value: i.phone.chip ?? unknown },
        { label: f('memory'), value: room(i.phone.memoryMb) }, { label: f('free'), value: room(i.phone.freeMb) },
        { label: f('screen'), value: i.phone.width && i.phone.height ? `${i.phone.width} × ${i.phone.height}${i.phone.scale ? ` @${i.phone.scale}x` : ''}` : unknown },
      ] },
      { title: f('battery'), facts: [
        { label: f('charge'), value: i.battery.level === null ? unknown : formatPercent(i.battery.level), bad: bad.battery }, { label: f('charging'), value: yes(i.battery.charging) }, { label: f('saving'), value: yes(i.battery.saving) },
      ] },
      { title: f('net'), facts: [
        { label: f('type'), value: i.net.type === 'wifi' ? f('wifi') : i.net.type ? f(i.net.type) : unknown }, { label: f('ping'), value: num(i.net.ping, (n) => t('bugs.facts.ms', { n })), bad: bad.ping },
        { label: f('server'), value: i.net.online === null ? unknown : i.net.online ? f('online') : f('offline'), bad: i.net.online === false },
      ] },
      { title: f('app'), facts: [
        { label: f('version'), value: [i.app.version, i.app.update].filter(Boolean).join(' · ') || unknown },
        ...(i.app.updatedAt ? [{ label: f('updated'), value: `${formatDate(i.app.updatedAt, 'short')} ${formatTime(i.app.updatedAt)}` }] : []),
        { label: f('language'), value: isLanguage(i.app.language) ? LANGUAGE_NAMES[i.app.language] : unknown }, { label: f('theme'), value: i.app.theme ? f(i.app.theme) : unknown },
        { label: f('text'), value: i.app.text === null ? unknown : formatPercent(i.app.text) },
      ] },
    ];
  };
  const steps = (i: BugInfo) => i.steps.map((s) => ({
    at: formatTime(s.at),
    text: s.kind === 'page' ? t('bugs.steps.page', { page: [named(s.of), page(s.text ?? '')].filter(Boolean).join(' · ') }) : s.kind === 'error' ? t('bugs.steps.error', { text: s.text ?? '' }) : td(`bugs.steps.${s.kind}`, s.kind),
    bad: s.kind === 'error' || s.kind === 'offline',
  }));
  const tiles = (i: BugInfo): Fact[] => {
    const bad = looksBad(i);
    return [
      { label: t('bugs.facts.fps'), value: i.picture.fps === null ? '—' : formatNumber(i.picture.fps), bad: bad.fps },
      { label: t('bugs.facts.battery'), value: i.battery.level === null ? '—' : formatPercent(i.battery.level), bad: bad.battery },
      { label: t('bugs.facts.stopsShort'), value: i.picture.stops === null ? '—' : formatNumber(i.picture.stops), bad: bad.stops },
      { label: t('bugs.facts.ping'), value: i.net.ping === null ? '—' : t('bugs.facts.ms', { n: formatNumber(i.net.ping) }), bad: bad.ping },
    ];
  };
  const reasons = REASONS.map((value) => ({ value, label: t(`bugs.reasons.${value}`) }));
  return { place, groups, steps, tiles, reasons, page };
}
