import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { useBlockUser } from '@/features/friends';
import { ReportSheet } from '@/features/moderation';
import { ActionList, Button, Sheet, Text, type MenuAction } from '@/shared/components';

import type { TableHand, TableSeat, TableState } from '../client/table.ts';
import type { Seat } from '../engine/types.ts';
import { shownScores } from '../engine/view.ts';

const createStyles = (t: Theme) => ({
  col: { gap: t.spacing.md },
  rowBetween: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 8 },
});

/** The helper (yardımlı tables only): Otomatik Diz, Düz Say and Çift Say, with the result of the last count. */
export function AssistSheet({ visible, onClose, hand, state }: { visible: boolean; onClose: () => void; hand: TableHand; state: TableState }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const a = state.assist;
  const is101 = state.view.config.mode === 'e101';
  const actions: MenuAction[] = [
    { key: 'auto', label: t('okey.assist.auto'), icon: 'sparkles-outline', onPress: () => hand.assist('auto') },
    { key: 'cs', label: t('okey.assist.countStraight'), icon: 'calculator-outline', onPress: () => hand.assist('countStraight') },
    { key: 'cp', label: t('okey.assist.countPairs'), icon: 'calculator-outline', onPress: () => hand.assist('countPairs') },
  ];
  return (
    <Sheet scroll visible={visible} title={t('okey.assist.title')} onClose={onClose} dim={false}>
      <View style={styles.col}>
        <ActionList actions={actions} onClose={() => undefined} />
        {a && (a.kind === 'countStraight' || a.kind === 'countPairs') ? (
          <View style={styles.col}>
            {a.kind === 'countStraight' ? (
              <Text variant="bodyStrong">{is101 ? t('okey.assist.resultPoints', { points: a.points ?? 0, limit: a.limit ?? 101 }) : t('okey.assist.resultGroups', { count: a.groups?.length ?? 0 })}</Text>
            ) : (
              <Text variant="bodyStrong">{t('okey.assist.resultPairs', { count: a.pairs ?? 0 })}</Text>
            )}
            {a.reachesLimit === true ? <Text variant="caption" tone="secondary">{t('okey.assist.reaches')}</Text> : null}
            {a.finishWith && a.finishWith.length > 0 ? <Text variant="caption" tone="secondary">{t('okey.assist.canFinish')}</Text> : null}
          </View>
        ) : null}
        <Text variant="caption" tone="secondary">{t('okey.assist.note')}</Text>
      </View>
    </Sheet>
  );
}

/** What can be done with a player: look at the name, report, block (not for computer players, not for yourself). */
export function SeatSheet({ seat, onClose, state }: { seat: Seat | null; onClose: () => void; state: TableState }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [report, setReport] = useState<TableSeat | null>(null);
  const block = useBlockUser();
  const info = seat === null ? undefined : state.seats[seat];
  const mine = info !== undefined && !state.watching && info.seat === state.view.seat;
  const other = info !== undefined && info.userId !== null && !mine && state.code !== null;
  const actions: MenuAction[] = other && info
    ? [
        { key: 'report', label: t('okey.seat.report'), icon: 'flag-outline', onPress: () => { onClose(); setReport(info); } },
        { key: 'block', label: t('okey.seat.block'), icon: 'ban-outline', danger: true, onPress: () => { if (info.userId) block.mutate(info.userId); onClose(); } },
      ]
    : [];
  return (
    <>
      <Sheet scroll visible={seat !== null && info !== undefined} title={info?.name ?? ''} onClose={onClose}>
        <View style={styles.col}>
          <Text variant="caption" tone="secondary">
            {info?.isBot ? t('okey.seat.botNote') : info?.gone ? t('okey.seat.goneNote') : info?.computer ? t('okey.seat.takeoverNote') : mine ? t('okey.seat.youNote') : other ? t('okey.seat.playerNote') : t('okey.seat.botNote')}
          </Text>
          {actions.length ? <ActionList actions={actions} onClose={() => undefined} /> : null}
        </View>
      </Sheet>
      {report?.userId ? <ReportSheet visible onClose={() => setReport(null)} targetKind="user" targetId={report.userId} /> : null}
    </>
  );
}

/** The result of a hand (and of the match): who won what, and the way to the next hand. */
export function ResultSheet({ state, pause, onNext }: {
  state: TableState;
  /** Between two hands: have I said that I am ready, for how many people the table waits, and for how many seconds at most. */
  pause: { ready: boolean; waiting: number; seconds: number } | null;
  onNext: () => void;
}) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [seen, setSeen] = useState(0);
  const v = state.view;
  const { over } = v;
  const gameOver = v.status === 'gameOver';
  if (!over) return null;
  const classic = v.config.mode === 'classic';
  const kind = t(`okey.result.kind.${over.kind}` as 'okey.result.kind.normal');
  const close = () => { setSeen(over.handNo); if (!gameOver && !state.watching && pause?.ready === false) onNext(); };
  return (
    <Sheet scroll visible={seen !== over.handNo} title={gameOver ? t('okey.result.gameOver') : t('okey.result.handOver', { no: over.handNo })} onClose={close} dim={false}>
      <View style={styles.col}>
        <Text variant="caption" tone="secondary">
          {over.finisher === null ? t('okey.result.draw') : t('okey.result.finishedBy', { name: state.seats[over.finisher]?.name ?? '', kind })}
          {over.elden ? ` (${t('okey.result.elden')})` : ''}{over.multiplier > 1 ? ` ×${over.multiplier}` : ''}
        </Text>
        {([0, 1, 2, 3] as Seat[]).map((s) => (
          <View key={s} style={styles.rowBetween}>
            <Text variant={s === v.seat && !state.watching ? 'bodyStrong' : 'body'} numberOfLines={1} style={{ flex: 1 }}>{state.seats[s]?.name ?? ''}</Text>
            <Text variant="caption" tone="secondary">{`${(over.deltas[s] ?? 0) > 0 && classic ? '+' : ''}${over.deltas[s] ?? 0}`}</Text>
            <Text variant="bodyStrong">{shownScores(v)[s] ?? 0}</Text>
          </View>
        ))}
        <Text variant="caption" tone="secondary">{classic ? t('okey.result.noteClassic') : t('okey.result.note101')}</Text>
        {gameOver || !pause ? null : (
          <>
            {state.watching ? null : <Button label={t('okey.result.next')} disabled={pause.ready} onPress={onNext} />}
            <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{pause.ready && pause.waiting > 0 ? t('okey.result.waiting', { count: pause.waiting }) : t('okey.result.nextIn', { count: pause.seconds })}</Text>
          </>
        )}
      </View>
    </Sheet>
  );
}
