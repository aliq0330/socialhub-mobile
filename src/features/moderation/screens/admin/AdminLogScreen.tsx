import { Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { formatDayLabel, formatTime, useT, type TKey } from '@/core/i18n';
import { ActionMenu, Badge, Button, EmptyState, ErrorState, IconButton, ListGroup, ListRow, LoadingState, Notice, Screen, Segmented, Sheet, Text, type IconName } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { MoreButton, TextPrompt } from '../../components/Bits';
import { severityTone, useModerationLabels } from '../../components/labels';
import { useAuditLog, useSecurityEvents, useUpdateSecurityEvent } from '../../hooks/useAdmin';
import { personLabel } from '../../services/mappers';
import type { SecurityEvent, StaffRole } from '../../types';

type Tab = 'audit' | 'security';

/** Action-name prefixes the server filters on (`left(action, n) = prefix`). */
const FILTERS: ReadonlyArray<{ prefix: string | null; label: TKey }> = [
  { prefix: null, label: 'moderation.admin.audit.filter.all' },
  { prefix: 'user_', label: 'moderation.admin.audit.filter.user' },
  { prefix: 'report_', label: 'moderation.admin.audit.filter.report' },
  { prefix: 'appeal_', label: 'moderation.admin.audit.filter.appeal' },
  { prefix: 'economy_', label: 'moderation.admin.audit.filter.economy' },
  { prefix: 'wallet_', label: 'moderation.admin.audit.filter.wallet' },
  { prefix: 'staff_', label: 'moderation.admin.audit.filter.staff' },
  { prefix: 'room_', label: 'moderation.admin.audit.filter.room' },
  { prefix: 'community_', label: 'moderation.admin.audit.filter.community' },
  { prefix: 'security_', label: 'moderation.admin.audit.filter.security' },
];

function iconFor(action: string): IconName {
  if (action.startsWith('user_restrict') || action.startsWith('restrict')) return 'lock';
  if (action.endsWith('_close')) return 'close';
  if (action.endsWith('_view')) return 'search';
  if (action.startsWith('appeal')) return 'check';
  if (action.startsWith('staff')) return 'people';
  if (action.startsWith('economy') || action.startsWith('wallet')) return 'coin';
  if (action.startsWith('report')) return 'flag';
  return 'shield';
}

/** An appeal's entry says how it was decided. */
function actionKey(action: string, detail: Record<string, unknown>): string {
  if (action === 'appeal_review' && typeof detail.approved === 'boolean') return detail.approved ? 'appeal_approved' : 'appeal_rejected';
  return action;
}

/** The time for today, else the day. */
function when(iso: string): string {
  return new Date(iso).toDateString() === new Date().toDateString() ? formatTime(iso) : formatDayLabel(iso);
}

const stamp = (iso: string) => <Text variant="caption" tone="secondary" style={{ fontSize: 11 }}>{when(iso)}</Text>;

function Audit({ filter }: { filter: string | null }) {
  const t = useT();
  const labels = useModerationLabels();
  const q = useAuditLog(filter);
  const rows = q.data?.pages.flat() ?? [];
  if (q.isPending) return <LoadingState layout="list" count={5} />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  if (rows.length === 0) return <EmptyState icon="chart" title={t('moderation.admin.audit.empty')} />;
  return (
    <>
      <ListGroup>
        {rows.map((l) => (
          <ListRow key={l.id} icon={iconFor(l.action)} title={labels.action(actionKey(l.action, l.detail))} subtitle={l.target ? `${personLabel(l.actor)} → ${personLabel(l.target)}` : personLabel(l.actor)} trailing={stamp(l.createdAt)} chevron={false} />
        ))}
      </ListGroup>
      <MoreButton visible={!!q.hasNextPage} loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} />
    </>
  );
}

function Events({ status }: { status: 'open' | 'all' }) {
  const t = useT();
  const labels = useModerationLabels();
  const q = useSecurityEvents(status);
  const update = useUpdateSecurityEvent();
  const [open, setOpen] = useState<SecurityEvent | null>(null);
  const [closing, setClosing] = useState<{ event: SecurityEvent; to: 'resolved' | 'dismissed' } | null>(null);
  const rows = q.data?.pages.flat() ?? [];
  if (q.isPending) return <LoadingState layout="list" count={4} />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  return (
    <>
      {update.isError && !closing ? <Notice tone="error" message={update.error.message} /> : null}
      {rows.length === 0 ? <EmptyState icon="shield" title={t('moderation.admin.security.empty')} /> : (
        <ListGroup>
          {rows.map((e) => (
            <ListRow key={e.id} icon="shield" title={labels.securityKind(e.kind)} subtitle={e.user ? personLabel(e.user) : t('moderation.admin.security.system')} trailing={stamp(e.createdAt)} chevron={false} onPress={() => setOpen(e)} />
          ))}
        </ListGroup>
      )}
      <MoreButton visible={!!q.hasNextPage} loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} />
      <Sheet scroll visible={open !== null} title={open ? labels.securityKind(open.kind) : ''} onClose={() => setOpen(null)}>
        {open ? (
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Badge label={labels.severity(open.severity)} tone={severityTone(open.severity)} />
              <Badge label={t(`moderation.admin.security.status.${open.status}`)} />
            </View>
            <Text variant="caption" tone="secondary">{[open.user ? personLabel(open.user) : null, open.resourceKind, when(open.createdAt)].filter(Boolean).join(' · ')}</Text>
            {Object.keys(open.detail).length > 0 ? <Text variant="caption" tone="muted" selectable>{JSON.stringify(open.detail)}</Text> : null}
            {open.resolution ? <Text variant="caption">{t('moderation.admin.security.resolution', { text: open.resolution })}</Text> : null}
            {open.status === 'open' ? <Button variant="secondary" label={t('moderation.admin.security.investigate')} onPress={() => { update.mutate({ id: open.id, status: 'investigating', resolution: null }); setOpen(null); }} /> : null}
            {open.status === 'open' || open.status === 'investigating' ? (
              <>
                <Button label={t('moderation.admin.security.resolve')} onPress={() => { setClosing({ event: open, to: 'resolved' }); setOpen(null); }} />
                <Button variant="ghost" label={t('moderation.admin.security.dismiss')} onPress={() => { setClosing({ event: open, to: 'dismissed' }); setOpen(null); }} />
              </>
            ) : null}
          </View>
        ) : null}
      </Sheet>
      <TextPrompt
        visible={closing !== null}
        title={closing?.to === 'resolved' ? t('moderation.admin.security.resolve') : t('moderation.admin.security.dismiss')}
        label={t('moderation.admin.security.resolutionLabel')}
        confirmLabel={t('moderation.common.confirm')}
        min={3}
        max={1000}
        loading={update.isPending}
        error={update.isError ? update.error.message : null}
        onClose={() => { setClosing(null); update.reset(); }}
        onConfirm={(resolution) => closing && update.mutate({ id: closing.event.id, status: closing.to, resolution }, { onSuccess: () => setClosing(null) })}
      />
    </>
  );
}

function Log({ role, start }: { role: StaffRole; start: Tab }) {
  const t = useT();
  const admin = role === 'admin';
  const [tab, setTab] = useState<Tab>(admin ? start : 'security');
  const [filter, setFilter] = useState<string | null>(null);
  const [status, setStatus] = useState<'open' | 'all'>('all');
  const [choosing, setChoosing] = useState(false);
  return (
    <Screen gap={12}>
      <Stack.Screen options={{ headerRight: () => <IconButton icon="sliders" label={t('moderation.admin.users.filterTitle')} onPress={() => setChoosing(true)} /> }} />
      <Segmented
        value={tab}
        onChange={(v) => (v === 'audit' && !admin ? undefined : setTab(v))}
        options={[{ value: 'audit', label: t('moderation.admin.log.audit') }, { value: 'security', label: t('moderation.admin.log.security') }]}
      />
      {!admin ? <Notice icon="lock" message={t('moderation.admin.log.adminOnly')} /> : null}
      {tab === 'audit' ? <Audit filter={filter} /> : <Events status={status} />}
      <ActionMenu
        visible={choosing}
        title={t('moderation.admin.users.filterTitle')}
        onClose={() => setChoosing(false)}
        actions={tab === 'audit'
          ? FILTERS.map((f) => ({ key: f.prefix ?? 'all', label: t(f.label), selected: filter === f.prefix, onPress: () => setFilter(f.prefix) }))
          : [
              { key: 'open', label: t('moderation.admin.security.open'), selected: status === 'open', onPress: () => setStatus('open') },
              { key: 'all', label: t('moderation.admin.security.all'), selected: status === 'all', onPress: () => setStatus('all') },
            ]}
      />
    </Screen>
  );
}

/** The log of staff actions (admins only; the server refuses moderators) and the security events found by the server. */
export function AdminAuditScreen() {
  return <AdminGate>{(role) => <Log role={role} start="audit" />}</AdminGate>;
}

export function AdminSecurityScreen() {
  return <AdminGate>{(role) => <Log role={role} start="security" />}</AdminGate>;
}
