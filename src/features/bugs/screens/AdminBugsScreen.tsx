import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, formatRelative, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { AdminGate } from '@/features/moderation';
import { Badge, Chip, EmptyState, ErrorState, LoadMore, LoadingState, Screen, Text, type BadgeTone } from '@/shared/components';

import { MarkedPicture } from '../components/Marks';
import { useFacts } from '../components/useFacts';
import { STATUSES, type BugRow, type BugStatus } from '../engine/types';
import { useBugList, useBugPictures } from '../hooks/useBugs';
import { ratioOf, senderName } from '../components/sender';

export const TONES: Readonly<Record<BugStatus, BadgeTone>> = { new: 'primary', looking: 'warning', fixed: 'neutral' };

function Row({ bug, picture }: { bug: BugRow; picture: string | undefined }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const { place, reasons } = useFacts();
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(ROUTES.adminBug(bug.id))}
      style={({ pressed }) => ({ flexDirection: 'row', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.surface, opacity: pressed ? 0.8 : 1 })}>
      <MarkedPicture uri={picture} marks={bug.marks} width={56} ratio={Math.min(1.7, ratioOf(bug))} round={10} />
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
          <Text variant="bodyStrong" numberOfLines={2} style={{ flex: 1 }}>{reasons.find((r) => r.value === bug.reason)?.label}</Text>
          <Badge label={t(`bugs.status.${bug.status}`)} tone={TONES[bug.status]} />
        </View>
        <Text variant="caption" tone="secondary" numberOfLines={2}>{[place(bug.info), senderName(bug.reporter), formatRelative(bug.createdAt)].join(' · ')}</Text>
        {bug.note ? <Text variant="caption" numberOfLines={2}>{bug.note}</Text> : null}
      </View>
    </Pressable>
  );
}

function Reports() {
  const t = useT();
  const [status, setStatus] = useState<BugStatus | null>('new');
  const q = useBugList(status);
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  const counts = q.data?.pages[0]?.counts;
  const pictures = useBugPictures(rows.flatMap((r) => (r.image ? [r.image] : [])));
  const label = (s: BugStatus) => (counts && counts[s] > 0 ? `${t(`bugs.status.${s}`)} (${formatNumber(counts[s])})` : t(`bugs.status.${s}`));
  return (
    <Screen gap={12} refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => void q.refetch()}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {STATUSES.map((s) => <Chip key={s} label={label(s)} selected={status === s} onPress={() => setStatus(s)} />)}
        <Chip label={t('bugs.staff.all')} selected={status === null} onPress={() => setStatus(null)} />
      </View>
      {q.isPending ? <LoadingState layout="list" count={4} /> : q.isError ? <ErrorState message={q.error.message} onRetry={() => void q.refetch()} /> : rows.length === 0 ? (
        <EmptyState icon="check" title={t('bugs.staff.empty')} description={t('bugs.staff.emptyBody')} />
      ) : rows.map((r) => <Row key={r.id} bug={r} picture={r.image ? pictures[r.image] : undefined} />)}
      <LoadMore query={q} />
    </Screen>
  );
}

/** Staff panel: the reports of the button, newest first. */
export function AdminBugsScreen() {
  return <AdminGate min="moderator">{() => <Reports />}</AdminGate>;
}
