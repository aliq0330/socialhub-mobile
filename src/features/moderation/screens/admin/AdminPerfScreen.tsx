import { useState } from 'react';
import { View } from 'react-native';

import { formatNumber, formatPercent, useT, useTDynamic } from '@/core/i18n';
import { Badge, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, Screen, Segmented, Sheet, StatCell, Text } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { usePerfSummary } from '../../hooks/useAdmin';
import type { PerfArea } from '../../types';

const DAYS = [7, 14, 30, 90] as const;
/** From this share of slow samples (%) a game is marked. */
const MUCH = 20;
const SOME = 8;

function Performance() {
  const t = useT();
  const td = useTDynamic();
  const [days, setDays] = useState<number>(14);
  const [open, setOpen] = useState<PerfArea | null>(null);
  const q = usePerfSummary(days);
  const nameOf = (area: string): string => {
    const [id = '', part] = area.split(':');
    const game = td(`moderation.admin.perf.areas.${id}`, td(`rewards.scopes.${id}`, id));
    return part === 'lobby' ? t('moderation.admin.perf.lobby', { game }) : part === 'shop' ? t('moderation.admin.perf.shop', { game }) : game;
  };
  const one = (n: number) => formatNumber(n, { maximumFractionDigits: 1 });
  if (q.isPending) return <Screen><LoadingState layout="list" count={5} /></Screen>;
  if (q.isError) return <Screen><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></Screen>;
  const p = q.data;
  return (
    <Screen gap={12} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Segmented accessibilityLabel={t('moderation.titles.adminPerf')} options={DAYS.map((d) => ({ value: String(d), label: t('moderation.admin.perf.period', { days: d }) }))} value={String(days)} onChange={(v) => setDays(Number(v))} />
      {p.areas.length === 0 ? <EmptyState icon="speedometer-outline" title={t('moderation.admin.perf.empty')} description={t('moderation.admin.perf.emptyBody')} /> : (
        <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <StatCell value={formatNumber(p.samples)} label={t('moderation.admin.perf.samples')} />
            <StatCell value={formatNumber(p.installs)} label={t('moderation.admin.perf.phones')} />
          </View>
          <ListGroup>
            {p.areas.map((a) => (
              <ListRow key={a.area} title={nameOf(a.area)} subtitle={t('moderation.admin.perf.pace', { fps: one(a.fps), slow: formatPercent(a.slow / 100) })}
                trailing={a.slow >= SOME ? <Badge label={formatPercent(a.slow / 100)} tone={a.slow >= MUCH ? 'danger' : 'warning'} /> : undefined} onPress={() => setOpen(a)} />
            ))}
          </ListGroup>
        </>
      )}
      <Sheet scroll visible={open !== null} title={open ? nameOf(open.area) : ''} onClose={() => setOpen(null)}>
        {open ? <Text variant="caption" tone="secondary">{t('moderation.admin.perf.stops', { stops: one(open.stops), ms: formatNumber(open.longestMs), load: one(open.loadMs / 1000) })}</Text> : null}
        <ListGroup>
          {(open?.chips ?? []).map((c) => (
            <ListRow key={c.chip} title={c.chip === 'unknown' ? t('moderation.admin.perf.unknownChip') : c.chip.replace(/_/g, ' ')}
              subtitle={`${t('moderation.admin.perf.chipLine', { fps: one(c.fps), slow: formatPercent(c.slow / 100), stops: one(c.stops) })}\n${[c.level ? td(`moderation.admin.perf.levels.${c.level}`, c.level) : null, t('moderation.admin.perf.count', { count: c.samples })].filter(Boolean).join(' · ')}`} />
          ))}
        </ListGroup>
      </Sheet>
    </Screen>
  );
}

/** How smoothly the 3D games and views run on which phones (`perf_sample`, docs/GAME-PERFORMANCE.md). Sums only, admins only. */
export function AdminPerfScreen() {
  return <AdminGate min="admin">{() => <Performance />}</AdminGate>;
}
