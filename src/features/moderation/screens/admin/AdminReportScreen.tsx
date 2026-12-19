import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Image, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDateTime, formatRelative, useT } from '@/core/i18n';
import { Badge, Button, Card, ErrorState, ListItem, LoadingState, Notice, Screen, Text } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { PersonLine, TextPrompt, byLine } from '../../components/Bits';
import { statusTone, useModerationLabels } from '../../components/labels';
import { needsResolution, nextStatuses } from '../../domain/policy';
import { useAddReportNote, useAdminReport, useAssignReport, useRemoveContent, useSetReportStatus } from '../../hooks/useAdmin';
import { need, useModerationUser } from '../../hooks/useModeration';
import type { ReportStatus, StaffRole } from '../../types';

/** A frozen copy of what was reported, as plain key/value text (it is data, never rendered as markup or links). */
function Snapshot({ data }: { data: Record<string, unknown> }) {
  const lines = Object.entries(data).filter(([, v]) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean');
  if (lines.length === 0) return null;
  return (
    <View style={{ gap: 2 }}>
      {lines.map(([k, v]) => (
        <Text key={k} variant="caption" selectable>
          <Text variant="caption" tone="secondary">{k}: </Text>{String(v)}
        </Text>
      ))}
    </View>
  );
}

interface EvidenceFile {
  kind: string;
  bucket: string;
  path: string;
}

function filesOf(snapshot: Record<string, unknown>): EvidenceFile[] {
  const raw = snapshot.media;
  if (!Array.isArray(raw)) return [];
  const out: EvidenceFile[] = [];
  for (const m of raw) {
    const o = m && typeof m === 'object' ? (m as Record<string, unknown>) : null;
    if (o && typeof o.bucket === 'string' && typeof o.path === 'string') out.push({ kind: typeof o.kind === 'string' ? o.kind : 'image', bucket: o.bucket, path: o.path });
  }
  return out;
}

/** The photos of a reported post, shown to staff from short-lived links (a video is only named: it is opened from its link). */
function EvidenceMedia({ files }: { files: EvidenceFile[] }) {
  const t = useT();
  const key = files.map((f) => `${f.bucket}/${f.path}`).join('|');
  const urls = useQuery({ queryKey: ['moderation', 'evidenceMedia', key], queryFn: () => need().signedUrls(files), staleTime: 5 * 60_000 });
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {files.map((f) => {
        const url = urls.data?.[`${f.bucket}/${f.path}`];
        return f.kind === 'image' && url ? (
          <Image key={f.path} source={{ uri: url }} style={{ width: 96, height: 96, borderRadius: 10 }} resizeMode="cover" accessibilityIgnoresInvertColors />
        ) : (
          <Text key={f.path} variant="caption" tone="secondary" selectable>{f.kind === 'video' ? t('moderation.admin.report.videoFile') : t('moderation.admin.report.fileMissing')}</Text>
        );
      })}
    </View>
  );
}

function Detail({ role, reportId }: { role: StaffRole; reportId: string }) {
  const t = useT();
  const labels = useModerationLabels();
  const { user } = useModerationUser();
  const q = useAdminReport(reportId);
  const assign = useAssignReport();
  const note = useAddReportNote();
  const setStatus = useSetReportStatus();
  const remove = useRemoveContent();
  const [removing, setRemoving] = useState(false);
  const [noting, setNoting] = useState(false);
  const [moving, setMoving] = useState<ReportStatus | null>(null);
  if (q.isPending) return <Screen><LoadingState layout="list" count={4} /></Screen>;
  if (q.isError) return <Screen><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></Screen>;
  const r = q.data;
  const own = r.reporter?.id === user;
  const moves = own ? [] : nextStatuses(r.status, role);
  const removable = (r.targetKind === 'post' || r.targetKind === 'comment') && !own;
  const failure = [assign, setStatus, remove].find((m) => m.isError)?.error;
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Card>
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Badge label={labels.status(r.status)} tone={statusTone(r.status)} />
            <Badge label={t('moderation.admin.reports.priority', { value: r.priority })} tone={r.priority >= 4 ? 'danger' : 'neutral'} />
            {r.source === 'chat_report' ? <Badge label={t('moderation.admin.report.fromChat')} tone="info" /> : null}
          </View>
          <Text variant="subheading">{`${labels.kind(r.targetKind)} · ${labels.reason(r.reasonId)}`}</Text>
          {r.description ? <Text variant="body" selectable>{r.description}</Text> : null}
          <Text variant="caption" tone="secondary">{t('moderation.admin.report.created', { when: formatDateTime(r.createdAt) })}</Text>
          {r.reportsOnTarget > 1 ? <Text variant="caption" tone="secondary">{t('moderation.admin.reports.onTarget', { count: r.reportsOnTarget })}</Text> : null}
          {r.resolution ? <Notice tone="info" title={t('moderation.admin.report.resolution')} message={r.resolution} /> : null}
        </View>
      </Card>

      <Text variant="overline">{t('moderation.admin.report.people')}</Text>
      <Card padded={false}>
        <PersonLine person={r.targetUser} subtitle={t('moderation.admin.report.reported')}
          trailing={r.targetStatus ? <Badge label={labels.userStatus(r.targetStatus)} tone={r.targetStatus === 'active' ? 'neutral' : 'warning'} /> : undefined}
          onPress={r.targetUser ? () => router.push(`${ROUTES.adminUser(r.targetUser?.id ?? '')}?report=${encodeURIComponent(r.id)}`) : undefined} />
        <PersonLine person={r.reporter} subtitle={t('moderation.admin.report.reporter')} />
        <PersonLine person={r.assignedTo} subtitle={r.assignedTo ? t('moderation.admin.report.assignee') : t('moderation.admin.report.unassigned')} />
      </Card>

      <View style={{ gap: 8 }}>
        {own ? <Notice tone="info" message={t('moderation.admin.report.ownReport')} /> : null}
        {r.assignedTo?.id !== user && moves.length > 0 ? (
          <Button label={t('moderation.admin.report.assignMe')} icon="hand-left-outline" variant="secondary" loading={assign.isPending} onPress={() => assign.mutate({ reportId, assignee: null })} />
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {moves.map((s) => (
            <Button key={s} compact variant={s === 'action_taken' ? 'primary' : 'secondary'} label={t('moderation.admin.report.moveTo', { status: labels.status(s) })}
              loading={setStatus.isPending && setStatus.variables?.status === s}
              onPress={() => (needsResolution(s) || s === 'escalated' ? setMoving(s) : setStatus.mutate({ reportId, status: s, resolution: null }))} />
          ))}
        </View>
        {removable && !remove.isSuccess ? (
          <Button
            label={r.targetKind === 'post' ? t('moderation.admin.report.removePost') : t('moderation.admin.report.removeComment')}
            icon="trash-outline"
            variant="secondary"
            onPress={() => setRemoving(true)}
          />
        ) : null}
        {remove.isSuccess ? <Notice tone="success" message={t('moderation.admin.report.removed')} /> : null}
        {failure ? <Notice tone="error" message={failure.message} /> : null}
      </View>

      <Text variant="overline">{t('moderation.admin.report.evidence')}</Text>
      {r.evidence.length === 0 ? <Text variant="caption" tone="secondary">{t('moderation.admin.report.noEvidence')}</Text> : r.evidence.map((e) => (
        <Card key={e.id}>
          <View style={{ gap: 6 }}>
            <Text variant="captionStrong">{`${e.kind} · ${formatRelative(e.createdAt)}`}</Text>
            <Snapshot data={e.snapshot} />
            {filesOf(e.snapshot).length > 0 ? <EvidenceMedia files={filesOf(e.snapshot)} /> : null}
          </View>
        </Card>
      ))}

      <Text variant="overline">{t('moderation.admin.report.notes')}</Text>
      {r.notes.map((n) => (
        <Card key={n.id}>
          <Text variant="body" selectable>{n.body}</Text>
          <Text variant="caption" tone="secondary">{byLine(n.author, n.createdAt)}</Text>
        </Card>
      ))}
      <Button label={t('moderation.admin.report.addNote')} icon="create-outline" variant="ghost" onPress={() => setNoting(true)} />

      <Text variant="overline">{t('moderation.admin.report.history')}</Text>
      {r.history.length === 0 ? <Text variant="caption" tone="secondary">{t('moderation.admin.report.noHistory')}</Text> : (
        <Card padded={false}>
          {r.history.map((h, i) => <ListItem key={`${h.createdAt}-${i}`} title={labels.action(h.action)} subtitle={byLine(h.actor, h.createdAt)} />)}
        </Card>
      )}

      <TextPrompt
        visible={removing}
        title={r.targetKind === 'post' ? t('moderation.admin.report.removePost') : t('moderation.admin.report.removeComment')}
        message={t('moderation.admin.report.removeHint')}
        label={t('moderation.admin.report.removeReason')}
        confirmLabel={t('moderation.admin.report.removeConfirm')}
        destructive
        min={3}
        max={500}
        loading={remove.isPending}
        error={remove.isError ? remove.error.message : null}
        onClose={() => { setRemoving(false); remove.reset(); }}
        onConfirm={(reason) => remove.mutate({ kind: r.targetKind === 'post' ? 'post' : 'comment', id: r.targetId, reason, reportId: r.id }, { onSuccess: () => setRemoving(false) })}
      />
      <TextPrompt
        visible={noting}
        title={t('moderation.admin.report.addNote')}
        message={t('moderation.admin.report.noteHint')}
        label={t('moderation.admin.report.note')}
        confirmLabel={t('moderation.common.save')}
        min={1}
        max={2000}
        loading={note.isPending}
        error={note.isError ? note.error.message : null}
        onClose={() => { setNoting(false); note.reset(); }}
        onConfirm={(body) => note.mutate({ reportId, body }, { onSuccess: () => setNoting(false) })}
      />
      <TextPrompt
        visible={moving !== null}
        title={moving ? t('moderation.admin.report.moveTo', { status: labels.status(moving) }) : ''}
        message={moving === 'action_taken' ? t('moderation.admin.report.actionHint') : undefined}
        label={t('moderation.admin.report.resolution')}
        confirmLabel={t('moderation.common.confirm')}
        min={moving && needsResolution(moving) ? 3 : 0}
        max={1000}
        loading={setStatus.isPending}
        error={setStatus.isError ? setStatus.error.message : null}
        onClose={() => { setMoving(null); setStatus.reset(); }}
        onConfirm={(resolution) => moving && setStatus.mutate({ reportId, status: moving, resolution: resolution || null }, { onSuccess: () => setMoving(null) })}
      />
    </Screen>
  );
}

/** One report: what was reported (with the frozen evidence), who, notes, history, and the status workflow the server allows. */
export function AdminReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AdminGate>{(role) => <Detail role={role} reportId={String(id ?? '')} />}</AdminGate>;
}
