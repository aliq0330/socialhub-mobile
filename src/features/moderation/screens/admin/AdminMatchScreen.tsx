import { useState } from 'react';
import { View } from 'react-native';

import { formatNumber, formatPercent, useT, useTDynamic, type TFunction } from '@/core/i18n';
import { moduleRegistry } from '@/core/modules';
import { Badge, Button, EmptyState, ErrorState, IconButton, ListGroup, ListRow, LoadingState, Notice, Screen, Segmented, Sheet, StatCell, Text } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { MATCH_DAYS, adviceFor, fieldsFor, sameNumbers, stepped, type MatchField } from '../../domain/match';
import { useMatch, useSetMatch } from '../../hooks/useAdmin';
import { FEATURE_PARTS_EXTENSION, type FeatureParts } from '../../public';
import type { MatchGame, MatchHall, MatchNumbers, StaffRole } from '../../types';

function span(t: TFunction, seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m === 0 ? t('moderation.admin.match.sec', { s }) : s === 0 ? t('moderation.admin.match.min', { m }) : t('moderation.admin.match.minSec', { m, s });
}

function Setting({ field, label, text, value, onChange }: { field: MatchField; label: string; text: string; value: number; onChange: ((v: number) => void) | null }) {
  const t = useT();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52 }}>
      <Text style={{ flex: 1 }}>{label}</Text>
      {onChange ? <IconButton icon="remove" label={t('moderation.admin.match.less', { name: label })} disabled={value <= field.min} onPress={() => onChange(stepped(field, value, -1))} /> : null}
      <Text variant="bodyStrong" style={{ minWidth: 84, textAlign: 'center', fontVariant: ['tabular-nums'] }}>{text}</Text>
      {onChange ? <IconButton icon="add" label={t('moderation.admin.match.moreOf', { name: label })} disabled={value >= field.max} onPress={() => onChange(stepped(field, value, 1))} /> : null}
    </View>
  );
}

function Settings({ gameId, hall, may }: { gameId: string; hall: MatchHall; may: boolean }) {
  const t = useT();
  const set = useSetMatch();
  const [now, setNow] = useState<MatchNumbers>(hall.numbers);
  const [saved, setSaved] = useState<MatchNumbers>(hall.numbers);
  const send = (numbers: MatchNumbers | null) => set.mutate({ gameId, numbers }, { onSuccess: (n) => { setNow(n); setSaved(n); } });
  const change = (key: keyof MatchNumbers) => (may ? (v: number) => { set.reset(); setNow((n) => ({ ...n, [key]: v })); } : null);
  return (
    <View style={{ gap: 8 }}>
      <Text variant="overline">{t('moderation.admin.match.settings')}</Text>
      {hall.seats <= 2 ? <Text variant="caption" tone="secondary">{t('moderation.admin.match.two')}</Text> : null}
      {fieldsFor(hall.seats).map((f) => (
        <Setting key={f.key} field={f} label={t(`moderation.admin.match.field.${f.key}`)} value={now[f.key]} onChange={change(f.key)}
          text={f.seconds ? span(t, now[f.key]) : f.key === 'extras' ? t('moderation.admin.match.times', { count: now.extras }) : t('moderation.admin.match.persons', { count: now.openAt })} />
      ))}
      {set.isError ? <Notice tone="error" message={set.error.message} /> : null}
      {set.isSuccess ? <Notice tone="success" message={t('moderation.admin.match.saved')} /> : null}
      {may ? (
        <>
          <Button label={t('moderation.admin.match.save')} disabled={sameNumbers(now, saved)} loading={set.isPending} onPress={() => send(now)} />
          <Button label={t('moderation.admin.match.reset')} variant="secondary" disabled={set.isPending || (sameNumbers(saved, hall.standard) && sameNumbers(now, saved))} onPress={() => send(null)} />
          <Text variant="caption" tone="muted">{t('moderation.admin.match.forAll')}</Text>
        </>
      ) : <Text variant="caption" tone="muted">{t('moderation.admin.match.lookOnly')}</Text>}
    </View>
  );
}

function GameNumbers({ g }: { g: MatchGame }) {
  const t = useT();
  const h = g.hall;
  const n = (v: number) => formatNumber(v);
  const advice = adviceFor(g);
  return (
    <>
      {advice ? <Notice tone="info" message={t(`moderation.admin.match.advice.${advice}`, { percent: formatPercent(h && h.matches > 0 ? h.withBots / h.matches : 0) })} /> : null}
      <ListGroup title={t('moderation.admin.match.search')}>
        <ListRow title={t('moderation.admin.match.wait')} value={g.wait === null ? '–' : span(t, g.wait)} />
        <ListRow title={t('moderation.admin.match.searched')} subtitle={t('moderation.admin.match.byPeople', { count: g.people })} value={n(g.searches)} />
        <ListRow title={t('moderation.admin.match.found')} value={n(g.found)} />
        <ListRow title={t('moderation.admin.match.gaveUp')} value={n(g.gaveUp)} />
        {g.hours.length > 0 ? <ListRow title={t('moderation.admin.match.hours')} subtitle={g.hours.slice(0, 3).map((x) => `${String(x.hour).padStart(2, '0')}:00 (${n(x.n)})`).join(' · ')} /> : null}
      </ListGroup>
      {h ? (
        <ListGroup title={t('moderation.admin.match.hall')}>
          <ListRow title={t('moderation.admin.match.matches')} value={n(h.matches)} />
          <ListRow title={t('moderation.admin.match.real')} value={h.people === null ? '–' : formatNumber(h.people, { maximumFractionDigits: 1 })} />
          {h.seats > 2 ? <ListRow title={t('moderation.admin.match.withBots')} value={h.matches > 0 ? formatPercent(h.withBots / h.matches) : '–'} /> : null}
          {h.seats > 2 ? <ListRow title={t('moderation.admin.match.hallWait')} value={h.waited === null ? '–' : span(t, h.waited)} /> : null}
          {h.seats > 2 ? <ListRow title={t('moderation.admin.match.votes')} subtitle={t('moderation.admin.match.voteLine', { bots: n(h.bots), plain: n(h.plain), more: n(h.more) })} value={n(h.votes)} /> : null}
          <ListRow title={t('moderation.admin.match.left')} subtitle={h.lost > 0 ? t('moderation.admin.match.lost', { count: h.lost }) : undefined} value={n(h.left + h.lost)} />
        </ListGroup>
      ) : null}
    </>
  );
}

function Match({ role }: { role: StaffRole }) {
  const t = useT();
  const td = useTDynamic();
  const [days, setDays] = useState<number>(1);
  const [open, setOpen] = useState<string | null>(null);
  const q = useMatch(days);
  // the module of the games says how a game is called and pictured
  const parts = moduleRegistry.getExtensions<FeatureParts>(FEATURE_PARTS_EXTENSION).find((p) => p.module === 'games');
  const nameOf = (id: string) => parts?.groups().flatMap((g) => g.parts).find((p) => p.id === id)?.name ?? td(`rewards.scopes.${id}`, id);
  const games = q.data ?? [];
  const picked = games.find((g) => g.gameId === open) ?? null;
  const sum = (of: (g: MatchGame) => number) => games.reduce((n, g) => n + of(g), 0);
  const line = (g: MatchGame) => (g.searches === 0 ? t('moderation.admin.match.none') : [t('moderation.admin.match.lineSearches', { count: g.searches }), t('moderation.admin.match.lineFound', { count: g.found }), g.wait === null ? null : span(t, g.wait)].filter(Boolean).join(' · '));
  return (
    <Screen gap={12} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Segmented accessibilityLabel={t('moderation.titles.adminMatch')} options={MATCH_DAYS.map((d) => ({ value: String(d), label: d === 1 ? t('moderation.admin.match.today') : t('moderation.admin.match.period', { days: d }) }))} value={String(days)} onChange={(v) => setDays(Number(v))} />
      {q.isPending ? <LoadingState layout="list" count={6} /> : q.isError ? <ErrorState message={q.error.message} onRetry={() => void q.refetch()} /> : games.length === 0 ? <EmptyState icon="people" title={t('moderation.admin.match.none')} /> : (
        <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <StatCell value={formatNumber(sum((g) => g.searches))} label={t('moderation.admin.match.searched')} />
            <StatCell value={formatNumber(sum((g) => g.found))} label={t('moderation.admin.match.found')} />
            <StatCell value={formatNumber(sum((g) => g.gaveUp))} label={t('moderation.admin.match.gaveUp')} />
          </View>
          <ListGroup>
            {games.map((g) => (
              <ListRow key={g.gameId} leading={parts ? <parts.Picture gameId={g.gameId} size={44} /> : undefined} title={nameOf(g.gameId)} subtitle={line(g)}
                trailing={adviceFor(g) ? <Badge label={t('moderation.admin.match.look')} tone="warning" /> : undefined} onPress={() => setOpen(g.gameId)} />
            ))}
          </ListGroup>
          <Text variant="caption" tone="muted">{t('moderation.admin.match.foot')}</Text>
        </>
      )}
      <Sheet scroll visible={picked !== null} title={picked ? nameOf(picked.gameId) : ''} onClose={() => setOpen(null)}>
        {picked ? (
          <View style={{ gap: 12, paddingBottom: 8 }}>
            <GameNumbers g={picked} />
            {picked.hall ? <Settings key={picked.gameId} gameId={picked.gameId} hall={picked.hall} may={role === 'admin'} /> : null}
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}

/** How quick match does in every game, and the numbers of its hall (`admin_match`, `admin_set_match`, docs/GAME-HALLS.md). Moderators look, admins change. */
export function AdminMatchScreen() {
  return <AdminGate min="moderator">{(role) => <Match role={role} />}</AdminGate>;
}
