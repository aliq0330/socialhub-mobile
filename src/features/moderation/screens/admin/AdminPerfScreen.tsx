import { useState } from 'react';
import { View } from 'react-native';

import { PARTS, mostOf, type Parts, type ViewRecord } from '@/core/gl';
import { formatDateTime, formatNumber, formatPercent, formatRelative, useT, useTDynamic } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Badge, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, Screen, Segmented, Sheet, StatCell, Text } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { usePerfSummary, usePhoneRecords } from '../../hooks/useAdmin';
import type { PerfArea } from '../../types';

/** The time filter, in hours. */
const HOURS = [1, 24, 168, 720, 2160] as const;
/** From this share of slow samples (%) a game is marked. */
const MUCH = 20;
const SOME = 8;

const one = (n: number) => formatNumber(n, { maximumFractionDigits: 1 });
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const badge = (slow: number) => (slow >= SOME ? <Badge label={formatPercent(slow / 100)} tone={slow >= MUCH ? 'danger' : 'warning'} /> : undefined);

function useNameOf() {
  const t = useT();
  const td = useTDynamic();
  return (area: string): string => {
    const [id = '', part] = area.split(':');
    const game = td(`moderation.admin.perf.areas.${id}`, td(`rewards.scopes.${id}`, id));
    return part === 'lobby' ? t('moderation.admin.perf.lobby', { game }) : part === 'shop' ? t('moderation.admin.perf.shop', { game }) : game;
  };
}

/** The sums of every phone. */
function AllPhones({ hours }: { hours: number }) {
  const t = useT();
  const td = useTDynamic();
  const nameOf = useNameOf();
  const [open, setOpen] = useState<PerfArea | null>(null);
  const q = usePerfSummary(hours);
  if (q.isPending) return <LoadingState layout="list" count={5} />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  const p = q.data;
  if (p.areas.length === 0) return <EmptyState icon="speedometer-outline" title={t('moderation.admin.perf.nothing')} description={t('moderation.admin.perf.emptyBody')} />;
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <StatCell value={formatNumber(p.samples)} label={t('moderation.admin.perf.samples')} />
        <StatCell value={formatNumber(p.installs)} label={t('moderation.admin.perf.phones')} />
      </View>
      <ListGroup>
        {p.areas.map((a) => (
          <ListRow key={a.area} title={nameOf(a.area)} subtitle={`${t('moderation.admin.perf.pace', { fps: one(a.fps), slow: formatPercent(a.slow / 100) })}${a.lastAt ? `\n${t('moderation.admin.perf.lastAt', { when: formatRelative(a.lastAt) })}` : ''}`}
            trailing={badge(a.slow)} onPress={() => setOpen(a)} />
        ))}
      </ListGroup>
      <Sheet scroll visible={open !== null} title={open ? nameOf(open.area) : ''} onClose={() => setOpen(null)}>
        {open ? <Text variant="caption" tone="secondary">{t('moderation.admin.perf.stops', { stops: one(open.stops), ms: formatNumber(open.longestMs), load: one(open.loadMs / 1000) })}</Text> : null}
        <ListGroup>
          {(open?.chips ?? []).map((c) => (
            <ListRow key={c.chip} title={c.chip === 'unknown' ? t('moderation.admin.perf.unknownChip') : c.chip.replace(/_/g, ' ')}
              subtitle={`${t('moderation.admin.perf.chipLine', { fps: one(c.fps), slow: formatPercent(c.slow / 100), stops: one(c.stops) })}\n${[c.level ? td(`moderation.admin.perf.levels.${c.level}`, c.level) : null, t('moderation.admin.perf.count', { count: c.samples })].filter(Boolean).join(' · ')}`} />
          ))}
        </ListGroup>
      </Sheet>
    </>
  );
}

/** What a picture was spent on, as bars; the longest bar is the first thing to look at. */
function Spent({ title, parts }: { title: string; parts: Parts }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const top = mostOf(parts);
  return (
    <View style={{ gap: 10 }}>
      <Text variant="bodyStrong">{title}</Text>
      {PARTS.map((p) => (
        <View key={p} style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Text variant={p === top ? 'captionStrong' : 'caption'} style={{ flex: 1 }}>{t(`moderation.admin.perf.parts.${p}`)}</Text>
            <Text variant={p === top ? 'captionStrong' : 'caption'}>{t('moderation.admin.perf.part', { ms: one(parts[p]) })}</Text>
          </View>
          <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: colors.border, overflow: 'hidden' }}>
            <View style={{ height: 8, width: `${Math.round((parts[p] * 100) / Math.max(1, parts[top]))}%`, borderRadius: radius.pill, backgroundColor: p === top ? colors.danger : colors.primary }} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Every look at a 3D view of this phone, sent or not. */
function ThisPhone({ hours }: { hours: number }) {
  const t = useT();
  const nameOf = useNameOf();
  const [open, setOpen] = useState<ViewRecord | null>(null);
  const q = usePhoneRecords();
  if (q.isPending) return <LoadingState layout="list" count={5} />;
  const list = (q.data ?? []).filter((r) => r.at + r.seconds * 1000 > q.dataUpdatedAt - hours * 3_600_000);
  return (
    <>
      <Text variant="caption" tone="secondary">{t('moderation.admin.perf.mineBody')}</Text>
      {list.length === 0 ? <EmptyState icon="speedometer-outline" title={t('moderation.admin.perf.nothing')} /> : (
        <ListGroup>
          {list.map((r) => (
            <ListRow key={r.at} title={nameOf(r.area)} trailing={badge(r.slow)} onPress={() => setOpen(r)}
              subtitle={`${formatDateTime(r.at)} · ${clock(r.seconds)}\n${t('moderation.admin.perf.mineLine', { fps: one(r.fps), slow: formatPercent(r.slow / 100), stops: formatNumber(r.stops)})}`} />
          ))}
        </ListGroup>
      )}
      <Sheet scroll visible={open !== null} title={open ? nameOf(open.area) : ''} onClose={() => setOpen(null)}>
        {open ? (
          <View style={{ gap: 18 }}>
            <Text variant="caption" tone="secondary">{`${formatDateTime(open.at)} · ${clock(open.seconds)}\n${t('moderation.admin.perf.mineLine', { fps: one(open.fps), slow: formatPercent(open.slow / 100), stops: formatNumber(open.stops)})}\n${t('moderation.admin.perf.mineMore', { ms: formatNumber(open.longest), load: one(open.load / 1000) })}`}</Text>
            {open.parts ? <Spent title={t('moderation.admin.perf.slowParts')} parts={open.parts} /> : <Text variant="body">{t('moderation.admin.perf.noParts')}</Text>}
            {open.worst ? <Spent title={t('moderation.admin.perf.worstParts')} parts={open.worst} /> : null}
          </View>
        ) : null}
      </Sheet>
    </>
  );
}

function Performance() {
  const t = useT();
  const [mine, setMine] = useState(false);
  const [hours, setHours] = useState<number>(24);
  const all = usePerfSummary(hours);
  const own = usePhoneRecords();
  const label = (h: number) => (h === 1 ? t('moderation.admin.perf.hour') : h === 24 ? t('moderation.admin.perf.day') : t('moderation.admin.perf.period', { days: h / 24 }));
  return (
    <Screen gap={12} refreshing={mine ? own.isRefetching : all.isRefetching} onRefresh={() => void (mine ? own.refetch() : all.refetch())}>
      <Segmented accessibilityLabel={t('moderation.admin.perf.whose')} options={[{ value: 'all', label: t('moderation.admin.perf.all') }, { value: 'mine', label: t('moderation.admin.perf.mine') }]} value={mine ? 'mine' : 'all'} onChange={(v) => setMine(v === 'mine')} />
      <Segmented accessibilityLabel={t('moderation.admin.perf.time')} options={HOURS.map((h) => ({ value: String(h), label: label(h) }))} value={String(hours)} onChange={(v) => setHours(Number(v))} />
      {mine ? <ThisPhone hours={hours} /> : <AllPhones hours={hours} />}
    </Screen>
  );
}

/** How smoothly the 3D games and views run on which phones (`perf_sample`, docs/GAME-PERFORMANCE.md): sums of all phones, and the last looks of this one with what their slow pictures were spent on. Admins only. */
export function AdminPerfScreen() {
  return <AdminGate min="admin">{() => <Performance />}</AdminGate>;
}
