import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDateTime, formatNumber, formatRelative, useT } from '@/core/i18n';
import { ActionMenu, Badge, Button, Card, ErrorState, ListItem, LoadingState, Notice, Screen, Sheet, Text, TextField } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { MoreButton, PersonLine, TextPrompt, byLine } from '../../components/Bits';
import { statusTone, useModerationLabels } from '../../components/labels';
import { RestrictSheet } from '../../components/RestrictSheet';
import { ADJUST_REASON_MAX, ADJUST_REASON_MIN, REASON_MAX, REASON_MIN } from '../../domain/policy';
import { newAdjustKey, useAdjustCoins, useAdminUser, useRevokeRestriction, useSetStaffRole, useWalletTxs } from '../../hooks/useAdmin';
import type { Restriction, StaffRole } from '../../types';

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
    <Sheet visible={visible} title={t('moderation.adjust.title')} onClose={close}>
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

function Detail({ role, userId, reportId }: { role: StaffRole; userId: string; reportId: string | null }) {
  const t = useT();
  const labels = useModerationLabels();
  const q = useAdminUser(userId);
  const revoke = useRevokeRestriction();
  const setRole = useSetStaffRole();
  const [restricting, setRestricting] = useState(false);
  const [revoking, setRevoking] = useState<Restriction | null>(null);
  const [roleMenu, setRoleMenu] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [showTx, setShowTx] = useState(false);
  if (q.isPending) return <Screen><LoadingState layout="list" count={4} /></Screen>;
  if (q.isError) return <Screen><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></Screen>;
  const u = q.data;
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Card padded={false}>
        <PersonLine person={u.person} trailing={<Badge label={labels.userStatus(u.status)} tone={u.status === 'active' ? 'live' : u.status === 'suspended' ? 'danger' : 'warning'} />} />
      </Card>
      <Card>
        <View style={{ gap: 6 }}>
          {u.staffRole ? <Badge label={labels.role(u.staffRole)} tone="primary" /> : null}
          {u.bio ? <Text variant="body">{u.bio}</Text> : null}
          <Text variant="caption" tone="secondary">{t('moderation.admin.user.joined', { when: formatDateTime(u.createdAt) })}</Text>
          <Text variant="caption" tone="secondary">{u.lastSeenAt ? t('moderation.admin.user.lastSeen', { when: formatRelative(u.lastSeenAt) }) : t('moderation.admin.user.neverSeen')}</Text>
          <Text variant="caption" tone="secondary">{t('moderation.admin.user.counts', { by: u.reportsBy, against: u.reportsAgainst.length, security: u.securityEvents })}</Text>
          {u.wallet ? <Text variant="caption" tone="secondary">{t('moderation.admin.user.wallet', { balance: formatNumber(u.wallet.balance), earned: formatNumber(u.wallet.totalEarned), spent: formatNumber(u.wallet.totalSpent) })}</Text> : null}
        </View>
      </Card>
      <View style={{ gap: 8 }}>
        <Button label={t('moderation.restrict.open')} icon="shield-outline" onPress={() => setRestricting(true)} />
        {role === 'admin' ? <Button label={t('moderation.admin.user.staffRole')} icon="id-card-outline" variant="secondary" onPress={() => setRoleMenu(true)} /> : null}
        {role === 'admin' && u.wallet ? <Button label={t('moderation.adjust.open')} icon="wallet-outline" variant="secondary" onPress={() => setAdjusting(true)} /> : null}
        {setRole.isError ? <Notice tone="error" message={setRole.error.message} /> : null}
      </View>

      <Text variant="overline">{t('moderation.admin.user.restrictions')}</Text>
      {u.restrictions.length === 0 ? <Text variant="caption" tone="secondary">{t('moderation.admin.user.noRestrictions')}</Text> : (
        <Card padded={false}>
          {u.restrictions.map((r) => (
            <ListItem
              key={r.id}
              title={`${labels.restriction(r.kind)} · ${r.endsAt ? formatDateTime(r.endsAt) : t('moderation.duration.permanent')}`}
              subtitle={`${r.reason} · ${byLine(r.createdBy ?? null, r.createdAt)}`}
              trailing={r.active ? <Button label={t('moderation.revoke.button')} compact variant="secondary" onPress={() => setRevoking(r)} /> : <Badge label={r.revokedAt ? t('moderation.status2.lifted') : t('moderation.status2.ended')} />}
            />
          ))}
        </Card>
      )}

      <Text variant="overline">{t('moderation.admin.user.reportsAgainst')}</Text>
      {u.reportsAgainst.length === 0 ? <Text variant="caption" tone="secondary">{t('moderation.admin.user.noReports')}</Text> : (
        <Card padded={false}>
          {u.reportsAgainst.map((r) => (
            <ListItem key={r.id} title={`${labels.kind(r.targetKind)} · ${labels.reason(r.reasonId)}`} subtitle={formatRelative(r.createdAt)}
              trailing={<Badge label={labels.status(r.status)} tone={statusTone(r.status)} />} onPress={() => router.push(ROUTES.adminReport(r.id))} />
          ))}
        </Card>
      )}

      <Text variant="overline">{t('moderation.admin.user.actions')}</Text>
      {u.actions.length === 0 ? <Text variant="caption" tone="secondary">{t('moderation.admin.user.noActions')}</Text> : (
        <Card padded={false}>
          {u.actions.map((a) => <ListItem key={a.id} title={labels.action(a.action)} subtitle={`${a.reason ? `${a.reason} · ` : ''}${byLine(a.actor, a.createdAt)}`} />)}
        </Card>
      )}

      {u.wallet ? (
        showTx ? <Transactions userId={userId} /> : <Button label={t('moderation.admin.user.showTx')} variant="ghost" onPress={() => setShowTx(true)} />
      ) : null}

      <RestrictSheet visible={restricting} onClose={() => setRestricting(false)} role={role} userId={userId} targetRole={u.staffRole} reportId={reportId} />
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
          { key: 'moderator', label: labels.role('moderator'), selected: u.staffRole === 'moderator', onPress: () => setRole.mutate({ userId, role: 'moderator' }) },
          { key: 'admin', label: labels.role('admin'), selected: u.staffRole === 'admin', onPress: () => setRole.mutate({ userId, role: 'admin' }) },
          { key: 'none', label: t('moderation.admin.user.noRole'), danger: true, selected: u.staffRole === null, onPress: () => setRole.mutate({ userId, role: null }) },
        ]}
      />
      {role === 'admin' ? <AdjustSheet visible={adjusting} onClose={() => setAdjusting(false)} userId={userId} /> : null}
    </Screen>
  );
}

/** One account as staff see it: standing, restrictions, reports, actions taken, wallet; restrict, lift, change role, adjust coins. */
export function AdminUserScreen() {
  const { id, report } = useLocalSearchParams<{ id: string; report?: string }>();
  return <AdminGate>{(role) => <Detail role={role} userId={String(id ?? '')} reportId={report ? String(report) : null} />}</AdminGate>;
}
