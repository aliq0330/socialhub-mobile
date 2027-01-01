import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDate, formatTime, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { AdminGate } from '@/features/moderation';
import { ErrorState, IconButton, ListGroup, ListRow, LoadingState, Notice, Overlay, Screen, Segmented, Text } from '@/shared/components';

import { Facts } from '../components/Facts';
import { useFacts } from '../components/useFacts';
import { MarkedPicture } from '../components/Marks';
import { ratioOf, senderName } from '../components/sender';
import { STATUSES } from '../engine/types';
import { useBug, useBugPictures, useSetBug } from '../hooks/useBugs';

function Report({ id }: { id: string }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const { place, reasons, tiles } = useFacts();
  const screen = useWindowDimensions();
  const q = useBug(id);
  const set = useSetBug(id);
  const [large, setLarge] = useState(false);
  const bug = q.data;
  const pictures = useBugPictures(bug?.image ? [bug.image] : []);
  if (q.isPending) return <Screen><LoadingState layout="list" count={4} /></Screen>;
  if (!bug) return <Screen><ErrorState message={q.error?.message} onRetry={() => void q.refetch()} /></Screen>;
  const ratio = ratioOf(bug);
  const uri = bug.image ? pictures[bug.image] : undefined;
  const reason = reasons.find((r) => r.value === bug.reason)?.label ?? '';
  const facts = [
    { label: t('bugs.facts.place'), value: place(bug.info) }, { label: t('bugs.staff.when'), value: `${formatDate(bug.createdAt, 'short')} ${formatTime(bug.createdAt)}` },
    { label: t('bugs.facts.model'), value: bug.info.phone.model ?? t('bugs.facts.unknown') }, { label: t('bugs.facts.system'), value: bug.info.phone.system ?? t('bugs.facts.unknown') },
  ];
  const beside = ratio > 1;
  const width = Math.min(screen.width, screen.height / ratio);
  const sender = bug.reporter;
  return (
    <Screen gap={14} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Text variant="heading" accessibilityRole="header">{reason}</Text>
      <View style={{ flexDirection: beside ? 'row' : 'column', gap: 14 }}>
        {bug.image ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('bugs.staff.enlarge')} onPress={() => setLarge(true)}>
            <MarkedPicture uri={uri} marks={bug.marks} width={beside ? 148 : Math.min(360, screen.width - 32)} ratio={ratio} />
          </Pressable>
        ) : null}
        <View style={{ flex: beside ? 1 : undefined, minWidth: 0, gap: 10 }}>
          {facts.map((f) => (
            <View key={f.label}>
              <Text variant="caption" tone="secondary">{f.label}</Text>
              <Text variant="bodyStrong">{f.value}</Text>
            </View>
          ))}
          {bug.image ? null : <Text variant="caption" tone="muted">{t('bugs.staff.noPicture')}</Text>}
        </View>
      </View>
      {bug.note ? <View style={{ padding: 14, borderRadius: radius.lg, backgroundColor: colors.surface }}><Text variant="body">{bug.note}</Text></View> : null}
      <Segmented accessibilityLabel={t('bugs.staff.status')} options={STATUSES.map((value) => ({ value, label: t(`bugs.status.${value}`) }))} value={set.isPending ? set.variables : bug.status} onChange={(s) => set.mutate(s)} />
      {set.isError ? <Notice tone="error" message={set.error.message} /> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {tiles(bug.info).map((x) => (
          <View key={x.label} accessible style={{ flex: 1, minWidth: 0, paddingVertical: 10, paddingHorizontal: 6, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: 'center' }}>
            <Text variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit style={{ color: x.bad ? colors.warning : colors.text, fontVariant: ['tabular-nums'] }}>{x.value}</Text>
            <Text variant="caption" tone="secondary" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 11 }}>{x.label}</Text>
          </View>
        ))}
      </View>
      {sender ? <ListGroup><ListRow icon="profile" title={senderName(sender)} subtitle={t('bugs.staff.sender')} onPress={() => router.push(ROUTES.adminUser(sender.id))} /></ListGroup> : null}
      <Facts info={bug.info} />
      {large ? (
        <Overlay live onClose={() => setLarge(false)}>
          <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
            <MarkedPicture uri={uri} marks={bug.marks} width={Math.floor(width)} ratio={ratio} round={0} label={reason} />
            <View style={{ position: 'absolute', top: 52, end: 16 }}><IconButton icon="close" variant="hud" label={t('common.shared.close')} onPress={() => setLarge(false)} /></View>
          </View>
        </Overlay>
      ) : null}
    </Screen>
  );
}

/** Staff panel: one report with its picture, the marks on it and everything the phone said. */
export function AdminBugScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  return <AdminGate min="moderator">{() => <Report id={id} />}</AdminGate>;
}
