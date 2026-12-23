import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDateTime, formatDayLabel, formatNumber, formatRelative, useT } from '@/core/i18n';
import { ActionMenu, Avatar, Badge, Button, Card, ErrorState, ListGroup, ListItem, ListRow, LoadingState, Notice, Screen, Sheet, StatCell, Text, TextField } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { MoreButton, TextPrompt, byLine } from '../../components/Bits';
import { useModerationLabels } from '../../components/labels';
import { RestrictSheet } from '../../components/RestrictSheet';
import { ADJUST_REASON_MAX, ADJUST_REASON_MIN, REASON_MAX, REASON_MIN, staffRank } from '../../domain/policy';
import { newAdjustKey, useAdjustCoins, useAdminUser, useRevokeRestriction, useSetReportStatus, useSetStaffRole, useWalletTxs } from '../../hooks/useAdmin';
import { personLabel } from '../../services/mappers';
import type { Restriction, RestrictionKind, StaffRole } from '../../types';

function AdjustSheet({ visible, onClose, userId }: { visible: boolean; onClose: () => void; userId: string }) {
  const t = useT();
  const adjust = useAdjustCoins();
  const key = useRef(newAdjustKey());
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const coins = /^-?\d+$/.test(amount.trim()) ? Number(amount.trim()) : 0;
  const close = () => {
    setAmount('');
    setReason('');
    adjust.reset();
    onClose();
  };
  return (
    <Sheet scroll visible={visible} title={t('moderation.adjust.title')} onClose={close}>
      <View style={{ gap: 12 }}>
        <Text variant="body" tone="secondary">{t('moderation.adjust.body')}</Text>
        <TextField label={t('moderation.adjust.amount')} helper={t('moderation.adjust.amountHelper')} value={amount} onChangeText={setAmount} keyboardType="numbers-and-punctuation" />
        <TextField label={t('moderation.adjust.reason')} value={reason} onChangeText={setReason} multiline maxLength={ADJUST_REASON_MAX} />
        {adjust.isError ? <Notice tone="error" message={adjust.error.message} /> : null}
        {adjust.isSuccess ? <Notice tone="success" message={t('moderation.adjust.done')} /> : null}
        <Button
          label={t('moderation.adjust.confirm')}
          fullWidth
          disabled={coins === 0 || reason.trim().length < ADJUST_REASON_MIN || adjust.isSuccess}
          loading={adjust.isPending}
          // the key stays the same for retries of this adjustment and is renewed once the server has booked it
          onPress={() => adjust.mutate({ userId, coins, reason, requestId: key.current }, { onSuccess: () => { key.current = newAdjustKey(); } })}
        />
      </View>
    </Sheet>
  );
}

function Transactions({ userId }: { userId: string }) {
  const t = useT();
  const labels = useModerationLabels();
  const q = useWalletTxs(userId);
  if (q.isPending) return <LoadingState layout="list" count={3} />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  const rows = q.data.pages.flat();
  if (rows.length === 0) return <Text variant="caption" tone="secondary">{t('moderation.admin.economy.noTx')}</Text>;
  return (
    <>
      <Card padded={false}>
        {rows.map((x) => (
          <ListItem key={x.id} title={labels.txType(x.type)} subtitle={formatRelative(x.createdAt)}
            trailing={<Text variant="bodyStrong" tone={x.amount > 0 ? 'success' : 'secondary'}>{x.amount > 0 ? '+' : '−'}{formatNumber(Math.abs(x.amount))}</Text>} />
        ))}
      </Card>
      <MoreButton visible={!!q.hasNextPage} loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} />
    </>
  );
}

function Detail({ role, userId, reportId, note }: { role: StaffRole; userId: string; reportId: string | null; note: string }) {
  const t = useT();
  const labels = useModerationLabels();
  const q = useAdminUser(userId);
  const revoke = useRevokeRestriction();
  const setRole = useSetStaffRole();
  const setStatus = useSetReportStatus();
  const [restricting, setRestricting] = useState<RestrictionKind | null>(null);
  const [revoking, setRevoking] = useState<Restriction | null>(null);
  const [roleMenu, setRoleMenu] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [showTx, setShowTx] = useState(false);
  if (q.isPending) return <Screen><LoadingState layout="list" count={4} /></Screen>;
  if (q.isError) return <Screen><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></Screen>;
  const u = q.data;
  const acts = staffRank(role) >= staffRank('moderator');
  const canAct = acts && staffRank(u.staffRole) < staffRank(role);
  const name = personLabel(u.person);
  const handle = u.person.username ? `@${u.person.username}` : '';
  return (
    <Screen gap={12} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar name={name} uri={u.person.avatarUrl} userId={u.person.id} size={64} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="subheading" numberOfLines={1} style={{ fontSize: 18 }}>{name}</Text>
            <Text variant="caption" tone="secondary" numberOfLines={2}>{t('moderation.admin.user.handleJoined', { handle, when: formatRelative(u.createdAt) })}</Text>
          </View>
          <Badge label={labels.userStatus(u.status)} tone={u.status === 'active' ? 'live' : u.status === 'suspended' ? 'danger' : 'warning'} />
        </View>
      </Card>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <StatCell value={formatNumber(u.reportsAgainst.length)} label={t('moderation.admin.user.statReports')} />
        <StatCell value={formatNumber(u.restrictions.length)} label={t('moderation.admin.user.statRestrictions')} />
        <StatCell value={formatNumber(u.friends)} label={t('moderation.admin.user.statFriends')} />
      </View>

      {u.reportsAgainst.length > 0 ? (
        <ListGroup title={t('moderation.admin.nav.reports')}>
          {u.reportsAgainst.map((r) => (
            <ListRow key={r.id} icon="flag" title={t('moderation.myReports.title', { kind: labels.reasonShort(r.reasonId) })} subtitle={formatDayLabel(r.createdAt)}
              onPress={() => router.push(ROUTES.adminReport(r.id))} />
          ))}
        </ListGroup>
      ) : null}

      {canAct ? (
        <ListGroup title={t('moderation.admin.user.operations')}>
          <ListRow icon="messages" title={t('moderation.admin.user.limitMessages')} onPress={() => setRestricting('chat')} />
          <ListRow icon="cube-outline" title={t('moderation.admin.user.removeFromRooms')} onPress={() => setRestricting('room')} />
          <ListRow icon="lock" title={t('moderation.admin.user.suspend')} danger chevron={false} onPress={() => setRestricting('suspended')} />
        </ListGroup>
      ) : null}
      {setStatus.isError ? <Notice tone="error" message={setStatus.error.message} /> : null}
      {setStatus.isSuccess ? <Notice tone="success" message={t('moderation.admin.user.reportResolved')} /> : null}

      {u.restrictions.length > 0 ? (
        <ListGroup title={t('moderation.admin.user.restrictions')}>
          {u.restrictions.map((r) => (
            <ListRow
              key={r.id}
              icon="shield"
              title={`${labels.restriction(r.kind)} · ${r.endsAt ? formatDateTime(r.endsAt) : t('moderation.duration.permanent')}`}
              subtitle={`${r.reason} · ${byLine(r.createdBy ?? null, r.createdAt)}`}
              chevron={false}
              trailing={r.active && acts ? <Button label={t('moderation.revoke.button')} compact variant="secondary" onPress={() => setRevoking(r)} /> : <Badge label={r.active ? t('moderation.status2.active') : r.revokedAt ? t('moderation.status2.lifted') : t('moderation.status2.ended')} />}
            />
          ))}
        </ListGroup>
      ) : null}

      {canAct || role === 'admin' ? (
        <ListGroup title={t('moderation.admin.user.other')}>
          {canAct ? <ListRow icon="ban" title={t('moderation.admin.user.otherRestriction')} onPress={() => setRestricting('social')} /> : null}
          {role === 'admin' ? <ListRow icon="people" title={t('moderation.admin.user.staffRole')} value={u.staffRole ? labels.role(u.staffRole) : undefined} onPress={() => setRoleMenu(true)} /> : null}
          {role === 'admin' && u.wallet ? <ListRow icon="coin" title={t('moderation.adjust.open')} onPress={() => setAdjusting(true)} /> : null}
        </ListGroup>
      ) : null}
      {setRole.isError ? <Notice tone="error" message={setRole.error.message} /> : null}

      <Card>
        <View style={{ gap: 6 }}>
          {u.bio ? <Text variant="body">{u.bio}</Text> : null}
          <Text variant="caption" tone="secondary">{t('moderation.admin.user.joined', { when: formatDateTime(u.createdAt) })}</Text>
          <Text variant="caption" tone="secondary">{u.lastSeenAt ? t('moderation.admin.user.lastSeen', { when: formatRelative(u.lastSeenAt) }) : t('moderation.admin.user.neverSeen')}</Text>
          <Text variant="caption" tone="secondary">{t('moderation.admin.user.counts', { by: u.reportsBy, against: u.reportsAgainst.length, security: u.securityEvents })}</Text>
          {u.wallet ? <Text variant="caption" tone="secondary">{t('moderation.admin.user.wallet', { balance: formatNumber(u.wallet.balance), earned: formatNumber(u.wallet.totalEarned), spent: formatNumber(u.wallet.totalSpent) })}</Text> : null}
        </View>
      </Card>

      {u.actions.length > 0 ? (
        <ListGroup title={t('moderation.admin.user.actions')}>
          {u.actions.map((a) => <ListRow key={a.id} icon="clock" title={labels.action(a.action)} subtitle={`${a.reason ? `${a.reason} · ` : ''}${byLine(a.actor, a.createdAt)}`} />)}
        </ListGroup>
      ) : null}

      {u.wallet && acts ? (
        showTx ? <Transactions userId={userId} /> : <Button label={t('moderation.admin.user.showTx')} variant="ghost" onPress={() => setShowTx(true)} />
      ) : null}

      <RestrictSheet
        visible={restricting !== null}
        onClose={() => setRestricting(null)}
        role={role}
        userId={userId}
        targetRole={u.staffRole}
        reportId={reportId}
        initialKind={restricting ?? 'chat'}
        // opened from a report: applying the restriction resolves it, with the reviewer's note
        onApplied={() => { if (reportId && note.length >= 3) setStatus.mutate({ reportId, status: 'action_taken', resolution: note }); }}
      />
      <TextPrompt
        visible={revoking !== null}
        title={t('moderation.revoke.title')}
        label={t('moderation.revoke.reason')}
        confirmLabel={t('moderation.revoke.confirm')}
        min={REASON_MIN}
        max={REASON_MAX}
        loading={revoke.isPending}
        error={revoke.isError ? revoke.error.message : null}
        onClose={() => { setRevoking(null); revoke.reset(); }}
        onConfirm={(reason) => revoking && revoke.mutate({ id: revoking.id, reason }, { onSuccess: () => setRevoking(null) })}
      />
      <ActionMenu
        visible={roleMenu}
        title={t('moderation.admin.user.staffRole')}
        onClose={() => setRoleMenu(false)}
        actions={[
          ...(['admin', 'moderator', 'support'] as const).map((r) => ({ key: r, label: labels.role(r), selected: u.staffRole === r, onPress: () => setRole.mutate({ userId, role: r }) })),
          { key: 'none', label: t('moderation.admin.user.noRole'), danger: true, selected: u.staffRole === null, onPress: () => setRole.mutate({ userId, role: null }) },
        ]}
      />
      {role === 'admin' ? <AdjustSheet visible={adjusting} onClose={() => setAdjusting(false)} userId={userId} /> : null}
    </Screen>
  );
}

/** One account as staff see it: standing, reports, the actions staff can take; restrict, lift, change role, adjust coins. */
export function AdminUserScreen() {
  const { id, report, note } = useLocalSearchParams<{ id: string; report?: string; note?: string }>();
  return <AdminGate min="support">{(role) => <Detail role={role} userId={String(id ?? '')} reportId={report ? String(report) : null} note={note ? String(note) : ''} />}</AdminGate>;
}
