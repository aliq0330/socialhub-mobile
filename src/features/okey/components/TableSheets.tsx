import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { useBlockUser } from '@/features/friends';
import { ChipResult } from '@/features/games';
import { ReportSheet } from '@/features/moderation';
import { ActionList, Button, Chip, Sheet, Text, TextField, type MenuAction } from '@/shared/components';

import type { OkeySession, SessionState } from '../client/session.ts';
import { EMOTES } from '../room/protocol.ts';
import type { SeatInfo } from '../room/protocol.ts';
import type { Seat } from '../engine/types.ts';

type T = ReturnType<typeof useT>;
export function emoteText(t: T, id: string): string {
  const labels: Record<string, string> = {
    clap: t('okey.emote.clap'), laugh: t('okey.emote.laugh'), wow: t('okey.emote.wow'), sad: t('okey.emote.sad'),
    angry: t('okey.emote.angry'), thumb: t('okey.emote.thumb'), fire: t('okey.emote.fire'), gg: t('okey.emote.gg'),
  };
  return labels[id] ?? id;
}

const createStyles = (t: Theme) => ({
  col: { gap: t.spacing.md },
  row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  list: { maxHeight: 160 },
  line: { paddingVertical: 2 },
  rowBetween: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 8 },
});

/** Chat lines and quick emotes of the table. Text goes through the server, which limits its length and rate. */
export function ChatSheet({ visible, onClose, session, state }: { visible: boolean; onClose: () => void; session: OkeySession; state: SessionState }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [text, setText] = useState('');
  const send = () => {
    const v = text.trim();
    if (!v) return;
    session.say(v);
    setText('');
  };
  return (
    <Sheet visible={visible} title={t('okey.chat.title')} onClose={onClose} dim={false}>
      <View style={styles.col}>
        <View style={styles.row}>
          {EMOTES.map((id) => (<Chip key={id} label={emoteText(t, id)} onPress={() => session.emote(id)} />))}
        </View>
        <ScrollView style={styles.list}>
          {state.chat.length === 0 ? <Text variant="caption" tone="secondary">{t('okey.chat.empty')}</Text> : state.chat.slice(-30).map((c) => (
            <Text key={c.id} variant="caption" style={styles.line}>{`${state.room?.seats[c.seat]?.name ?? ''}: ${c.text}`}</Text>
          ))}
        </ScrollView>
        {state.local ? <Text variant="caption" tone="secondary">{t('okey.chat.localNote')}</Text> : (
          <TextField label={t('okey.chat.placeholder')} value={text} onChangeText={setText} maxLength={120} returnKeyType="send" onSubmitEditing={send} />
        )}
        {state.local ? null : <Button label={t('okey.chat.send')} onPress={send} disabled={text.trim().length === 0} />}
      </View>
    </Sheet>
  );
}

/** The helper (yardımlı tables only): Otomatik Diz, Düz Say and Çift Say, with the result of the last count. */
export function AssistSheet({ visible, onClose, session, state }: { visible: boolean; onClose: () => void; session: OkeySession; state: SessionState }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const a = state.assist;
  const is101 = state.view?.config.mode === 'e101';
  const actions: MenuAction[] = [
    { key: 'auto', label: t('okey.assist.auto'), icon: 'sparkles-outline', onPress: () => session.assist('auto') },
    { key: 'cs', label: t('okey.assist.countStraight'), icon: 'calculator-outline', onPress: () => session.assist('countStraight') },
    { key: 'cp', label: t('okey.assist.countPairs'), icon: 'calculator-outline', onPress: () => session.assist('countPairs') },
  ];
  return (
    <Sheet visible={visible} title={t('okey.assist.title')} onClose={onClose} dim={false}>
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
export function SeatSheet({ seat, onClose, state }: { seat: Seat | null; onClose: () => void; state: SessionState }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [report, setReport] = useState<SeatInfo | null>(null);
  const block = useBlockUser();
  const info = seat === null ? undefined : state.room?.seats[seat];
  const other = info && info.userId !== null && info.seat !== state.room?.you && !state.local;
  const actions: MenuAction[] = other && info
    ? [
        { key: 'report', label: t('okey.seat.report'), icon: 'flag-outline', onPress: () => { onClose(); setReport(info); } },
        { key: 'block', label: t('okey.seat.block'), icon: 'ban-outline', danger: true, onPress: () => { if (info.userId) block.mutate(info.userId); onClose(); } },
      ]
    : [];
  return (
    <>
      <Sheet visible={seat !== null && info !== undefined} title={info?.name ?? ''} onClose={onClose}>
        <View style={styles.col}>
          <Text variant="caption" tone="secondary">
            {info?.isBot ? t('okey.seat.botNote') : info?.controller === 'bot' ? t('okey.seat.takeoverNote') : other ? t('okey.seat.playerNote') : t('okey.seat.youNote')}
          </Text>
          {actions.length ? <ActionList actions={actions} onClose={() => undefined} /> : null}
        </View>
      </Sheet>
      {report?.userId ? <ReportSheet visible onClose={() => setReport(null)} targetKind="user" targetId={report.userId} /> : null}
    </>
  );
}

/** The result of a hand (and of the game): who won what, and the way to the next hand. */
export function ResultSheet({ session, state, onLeave }: { session: OkeySession; state: SessionState; onLeave: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const v = state.view;
  const over = v?.over ?? null;
  const gameOver = v?.status === 'gameOver';
  if (!v || !over || !state.room) return null;
  const classic = v.config.mode === 'classic';
  const kind = t(`okey.result.kind.${over.kind}` as 'okey.result.kind.normal');
  return (
    <Sheet visible title={gameOver ? t('okey.result.gameOver') : t('okey.result.handOver', { no: over.handNo })} onClose={gameOver ? onLeave : () => session.nextHand()} dim={false}>
      <View style={styles.col}>
        <Text variant="caption" tone="secondary">
          {over.finisher === null ? t('okey.result.draw') : t('okey.result.finishedBy', { name: state.room.seats[over.finisher]?.name ?? '', kind })}
          {over.elden ? ` (${t('okey.result.elden')})` : ''}{over.multiplier > 1 ? ` ×${over.multiplier}` : ''}
        </Text>
        {([0, 1, 2, 3] as Seat[]).map((s) => (
          <View key={s} style={styles.rowBetween}>
            <Text variant={s === v.seat ? 'bodyStrong' : 'body'} numberOfLines={1} style={{ flex: 1 }}>{state.room?.seats[s]?.name ?? ''}</Text>
            <Text variant="caption" tone="secondary">{`${(over.deltas[s] ?? 0) > 0 && classic ? '+' : ''}${over.deltas[s] ?? 0}`}</Text>
            <Text variant="bodyStrong">{v.scores[s] ?? 0}</Text>
          </View>
        ))}
        <Text variant="caption" tone="secondary">{classic ? t('okey.result.noteClassic') : t('okey.result.note101')}</Text>
        {gameOver && !state.local ? <ChipResult gameId="okey" matchId={state.room.id} stake={state.room.settings.stake ?? 0} me={state.room.seats[v.seat]?.userId ?? null} nameOf={(id) => state.room?.seats.find((s) => s.userId === id)?.name ?? ''} /> : null}
        {gameOver ? <Button label={t('okey.result.leave')} onPress={onLeave} /> : <Button label={t('okey.result.next')} onPress={() => session.nextHand()} />}
      </View>
    </Sheet>
  );
}
