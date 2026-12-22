import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Image, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDateTime, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { ActionMenu, Avatar, Badge, Button, Card, ErrorState, ListGroup, ListRow, LoadingState, Notice, Screen, Text, TextField } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { TextPrompt, byLine } from '../../components/Bits';
import { statusTone, useModerationLabels } from '../../components/labels';
import { nextStatuses, staffRank } from '../../domain/policy';
import { useAddReportNote, useAdminReport, useAssignReport, useRemoveContent, useSetReportStatus } from '../../hooks/useAdmin';
import { need, useModerationUser } from '../../hooks/useModeration';
import { personLabel } from '../../services/mappers';
import type { StaffRole } from '../../types';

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

/** The reported words, when the frozen copy holds them; the other fields as small lines. */
function EvidenceBody({ data }: { data: Record<string, unknown> }) {
  const { colors } = useTheme();
  const text = [data.body, data.content, data.text, data.message, data.caption].find((v): v is string => typeof v === 'string' && v.length > 0);
  return (
    <View style={{ gap: 8, padding: 12, borderRadius: 16, backgroundColor: colors.surfaceSecondary }}>
      {text ? <Text variant="body" selectable style={{ fontSize: 13, lineHeight: 19 }}>{text}</Text> : <Snapshot data={data} />}
      {filesOf(data).length > 0 ? <EvidenceMedia files={filesOf(data)} /> : null}
    </View>
  );
}

function Detail({ role, reportId }: { role: StaffRole; reportId: string }) {
  const t = useT();
  const labels = useModerationLabels();
  const { user } = useModerationUser();
  const q = useAdminReport(reportId);
  const assign = useAssignReport();
  const add = useAddReportNote();
  const setStatus = useSetReportStatus();
  const remove = useRemoveContent();
  const [decision, setDecision] = useState('');
  const [needNote, setNeedNote] = useState(false);
  const [applying, setApplying] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [noting, setNoting] = useState(false);
  const [escalating, setEscalating] = useState(false);
  if (q.isPending) return <Screen><LoadingState layout="list" count={4} /></Screen>;
  if (q.isError) return <Screen><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></Screen>;
  const r = q.data;
  const own = r.reporter?.id === user;
  const moves = own || staffRank(role) < staffRank('moderator') ? [] : nextStatuses(r.status, role);
  const content = r.targetKind === 'post' || r.targetKind === 'comment';
  const failure = [assign, setStatus, remove].find((m) => m.isError)?.error;
  const note = decision.trim();

  const openTarget = (withNote: boolean) =>
    router.push(`${ROUTES.adminUser(r.targetUser?.id ?? '')}?report=${encodeURIComponent(r.id)}${withNote ? `&note=${encodeURIComponent(note)}` : ''}`);
  const finish = (status: 'action_taken' | 'dismissed') => setStatus.mutate({ reportId, status, resolution: note });
  const decide = (then: () => void) => {
    if (note.length < 3) return setNeedNote(true);
    setNeedNote(false);
    then();
  };

  const footer = moves.includes('dismissed') || moves.includes('action_taken') ? (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Button label={t('moderation.admin.report.reject')} variant="secondary" flex height={56} disabled={!moves.includes('dismissed') || setStatus.isPending} onPress={() => decide(() => finish('dismissed'))} />
      <Button
        label={t('moderation.admin.report.apply')}
        flex
        height={56}
        disabled={!moves.includes('action_taken')}
        loading={setStatus.isPending}
        onPress={() => decide(() => (content ? setApplying(true) : r.targetUser ? openTarget(true) : finish('action_taken')))}
      />
    </View>
  ) : undefined;

  return (
    <Screen gap={12} footer={footer} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Badge label={labels.status(r.status)} tone={statusTone(r.status)} />
        <Badge label={labels.reasonShort(r.reasonId)} />
        <Badge label={labels.kind(r.targetKind)} />
      </View>
      <ListGroup>
        <ListRow leading={<Avatar name={personLabel(r.reporter)} uri={r.reporter?.avatarUrl} userId={r.reporter?.id} size={44} />} title={t('moderation.admin.report.reporter')} subtitle={personLabel(r.reporter)}
          onPress={r.reporter ? () => router.push(ROUTES.adminUser(r.reporter?.id ?? '')) : undefined} />
        <ListRow leading={<Avatar name={personLabel(r.targetUser)} uri={r.targetUser?.avatarUrl} userId={r.targetUser?.id} size={44} />} title={t('moderation.admin.report.reported')} subtitle={personLabel(r.targetUser)}
          onPress={r.targetUser ? () => openTarget(false) : undefined} />
      </ListGroup>
      <Card>
        <Text variant="caption" tone="secondary">{t('moderation.admin.report.evidence')}</Text>
        <View style={{ gap: 8, marginTop: 8 }}>
          {r.evidence.length === 0 ? <Text variant="caption" tone="secondary">{t('moderation.admin.report.noEvidence')}</Text> : r.evidence.map((e) => <EvidenceBody key={e.id} data={e.snapshot} />)}
        </View>
      </Card>
      {r.description ? (
        <Card>
          <Text variant="caption" tone="secondary">{t('moderation.admin.report.reporterNote')}</Text>
          <Text variant="body" selectable style={{ marginTop: 4 }}>{r.description}</Text>
        </Card>
      ) : null}
      {r.resolution ? <Notice tone="info" title={t('moderation.admin.report.resolution')} message={r.resolution} /> : null}
      {footer ? (
        <TextField icon="pen" label={t('moderation.admin.report.decisionNote')} value={decision} onChangeText={(v) => { setDecision(v); setNeedNote(false); }} multiline maxLength={1000}
          error={needNote ? t('moderation.admin.report.noteNeeded') : undefined} />
      ) : null}
      {own ? <Notice tone="info" message={t('moderation.admin.report.ownReport')} /> : null}
      {remove.isSuccess ? <Notice tone="success" message={t('moderation.admin.report.removed')} /> : null}
      {failure ? <Notice tone="error" message={failure.message} /> : null}

      <ListGroup title={t('moderation.admin.report.more')}>
        {r.assignedTo?.id !== user && moves.length > 0 ? <ListRow icon="person" title={t('moderation.admin.report.assignMe')} onPress={() => assign.mutate({ reportId, assignee: null })} /> : null}
        {moves.includes('under_review') ? <ListRow icon="search" title={t('moderation.admin.report.moveTo', { status: labels.status('under_review') })} onPress={() => setStatus.mutate({ reportId, status: 'under_review', resolution: null })} /> : null}
        {moves.includes('escalated') ? <ListRow icon="flag" title={t('moderation.admin.report.moveTo', { status: labels.status('escalated') })} onPress={() => setEscalating(true)} /> : null}
        {moves.includes('closed') ? <ListRow icon="check" title={t('moderation.admin.report.moveTo', { status: labels.status('closed') })} onPress={() => setStatus.mutate({ reportId, status: 'closed', resolution: null })} /> : null}
        <ListRow icon="pen" title={t('moderation.admin.report.addNote')} onPress={() => setNoting(true)} />
        <ListRow icon="clock" title={t('moderation.admin.report.created', { when: formatDateTime(r.createdAt) })}
          subtitle={[t('moderation.admin.reports.priority', { value: r.priority }), r.source === 'chat_report' ? t('moderation.admin.report.fromChat') : null, r.reportsOnTarget > 1 ? t('moderation.admin.reports.onTarget', { count: r.reportsOnTarget }) : null, r.assignedTo ? `${t('moderation.admin.report.assignee')}: ${personLabel(r.assignedTo)}` : t('moderation.admin.report.unassigned')].filter(Boolean).join(' · ')} />
      </ListGroup>

      {r.notes.length > 0 ? (
        <ListGroup title={t('moderation.admin.report.notes')}>
          {r.notes.map((n) => <ListRow key={n.id} icon="pen" title={n.body} subtitle={byLine(n.author, n.createdAt)} />)}
        </ListGroup>
      ) : null}
      {r.history.length > 0 ? (
        <ListGroup title={t('moderation.admin.report.history')}>
          {r.history.map((h, i) => <ListRow key={`${h.createdAt}-${i}`} icon="clock" title={labels.action(h.action)} subtitle={byLine(h.actor, h.createdAt)} />)}
        </ListGroup>
      ) : null}

      <ActionMenu
        visible={applying}
        title={t('moderation.admin.report.apply')}
        onClose={() => setApplying(false)}
        actions={[
          { key: 'remove', label: r.targetKind === 'post' ? t('moderation.admin.report.removePost') : t('moderation.admin.report.removeComment'), danger: true, onPress: () => setRemoving(true) },
          ...(r.targetUser ? [{ key: 'restrict', label: t('moderation.restrict.open'), onPress: () => openTarget(true) }] : []),
          { key: 'done', label: t('moderation.admin.report.markDone'), onPress: () => finish('action_taken') },
        ]}
      />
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
        loading={add.isPending}
        error={add.isError ? add.error.message : null}
        onClose={() => { setNoting(false); add.reset(); }}
        onConfirm={(body) => add.mutate({ reportId, body }, { onSuccess: () => setNoting(false) })}
      />
      <TextPrompt
        visible={escalating}
        title={t('moderation.admin.report.moveTo', { status: labels.status('escalated') })}
        label={t('moderation.admin.report.resolution')}
        confirmLabel={t('moderation.common.confirm')}
        min={0}
        max={1000}
        loading={setStatus.isPending}
        error={setStatus.isError ? setStatus.error.message : null}
        onClose={() => { setEscalating(false); setStatus.reset(); }}
        onConfirm={(resolution) => setStatus.mutate({ reportId, status: 'escalated', resolution: resolution || null }, { onSuccess: () => setEscalating(false) })}
      />
    </Screen>
  );
}

/** One report: who, what (the frozen evidence), the decision note and the two decisions; everything else below. */
export function AdminReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AdminGate min="support">{(role) => <Detail role={role} reportId={String(id ?? '')} />}</AdminGate>;
}
