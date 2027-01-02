import { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { useMemoryRelief } from '@/core/gl';
import { useT } from '@/core/i18n';
import { Button, Text } from '@/shared/components';

import type { GameOptions } from '../../../kit/options';
import type { TableHand, TableState } from '../client/table.ts';
import type { MenuAt } from '../client/tableLayout.ts';
import type { Seat } from '../engine/types.ts';
import { SIGN } from './art.ts';
import { errorText } from './labels.ts';
import { MenuCard } from './MenuCard.tsx';
import { useOkeyTheme } from './skin.ts';
import { AssistSheet, ResultSheet, SeatSheet } from './TableSheets.tsx';
import { TableView } from './TableView.tsx';
import { TalkPanel, type Talk } from './TalkPanel.tsx';
import { useNow } from './useNow.ts';

/** How long a refused move is told, ms. */
const ERROR_MS = 2600;

export interface OkeyTableProps {
  state: TableState;
  hand: TableHand;
  /** The phone lies on its side already: the table is laid out once, in its final size. */
  settled: boolean;
  /** A move was refused; `seq` says that it happened again. */
  refused: { code: string; seq: number } | null;
  pause: { ready: boolean; waiting: number; endsAt: number | null } | null;
  onNext(): void;
  /** The computer plays my chair since I missed two turns; null = it does not. */
  onBack: (() => void) | null;
  onLeave(): void;
  onSettings(): void;
  talk: Talk;
  /** Trail, flames and flying tiles. */
  effects: boolean;
  /** The 3D table is chosen: the settings of its picture. */
  deep: GameOptions | null;
  /** The camera moves and tiles fly. */
  motion: boolean;
}

/** The Okey table with everything that opens over it: menu, talk, helper, a player's card, the result of a hand. Who plays and by what clock comes from outside, the theme from `OkeySkinProvider`. */
export function OkeyTable({ state, hand, settled, refused, pause, onNext, onBack, onLeave, onSettings, talk, effects, deep, motion }: OkeyTableProps) {
  const t = useT();
  const a = useOkeyTheme();
  const { width } = useWindowDimensions();
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const [talking, setTalking] = useState(false);
  // the newest line I have had before me; what comes after it lights the button
  const newest = talk.lines.at(-1)?.id ?? null;
  const [seen, setSeen] = useState(newest);
  if (talking && seen !== newest) setSeen(newest);
  const unread = !talking && newest !== seen && talk.lines.at(-1)?.mine !== true;
  const [assist, setAssist] = useState(false);
  const [seat, setSeat] = useState<Seat | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const now = useNow(pause !== null, 500);
  // The phone's memory runs short: the 3D table goes, then the effects; the match goes on (core/gl/memoryRelief.ts).
  const relief = useMemoryRelief('okey');
  const lost3d = relief > 0 && deep !== null;
  useEffect(() => {
    if (!lost3d) return undefined;
    setToast(t('okey.table.lowMemory'));
    const h = setTimeout(() => setToast(null), ERROR_MS * 2);
    return () => clearTimeout(h);
  }, [lost3d, t]);

  useEffect(() => {
    if (!refused) return undefined;
    setToast(errorText(t, refused.code));
    const h = setTimeout(() => setToast(null), ERROR_MS);
    return () => clearTimeout(h);
  }, [refused, t]);

  if (!settled) return <View style={[styles.fill, { backgroundColor: a.cloth[1] }]} />;

  const line = toast ?? (state.connected ? (state.watching ? t('games.play.spectating') : null) : t('okey.status.reconnecting'));
  return (
    <View style={styles.fill}>
      <TableView hand={hand} state={state} effects={effects && relief < 2} flames={effects && relief < 2 && deep === null} deep={relief > 0 ? null : deep} motion={motion} unread={unread} onMenu={setMenu} onChat={() => setTalking((x) => !x)} onAssist={() => setAssist(true)} onSeat={setSeat} />
      {line ? <View pointerEvents="none" style={styles.wrap}><View style={styles.toast}><Text variant="caption" style={styles.toastText}>{line}</Text></View></View> : null}
      {onBack && state.view.status === 'playing' ? (
        <View style={[styles.wrap, styles.back]} pointerEvents="box-none">
          <View style={styles.toast}><Text variant="caption" style={styles.toastText}>{t('okey.table.asleep')}</Text></View>
          <Button label={t('okey.table.wake')} icon="hand-left-outline" onPress={onBack} />
        </View>
      ) : null}
      {talking ? <TalkPanel width={width} talk={talk} onClose={() => setTalking(false)} /> : null}
      {menu ? <MenuCard at={menu} onClose={() => setMenu(null)} onSettings={onSettings} onLeave={onLeave} /> : null}
      <AssistSheet visible={assist} onClose={() => setAssist(false)} hand={hand} state={state} />
      <SeatSheet seat={seat} onClose={() => setSeat(null)} state={state} />
      <ResultSheet state={state} pause={pause && { ready: pause.ready, waiting: pause.waiting, seconds: pause.endsAt === null ? 0 : Math.max(0, Math.ceil((pause.endsAt - Math.max(now, Date.now())) / 1000)) }} onNext={onNext} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  wrap: { position: 'absolute', left: 0, right: 0, top: 52, alignItems: 'center', gap: 8 },
  back: { top: 92 },
  toast: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, backgroundColor: SIGN.bubble, maxWidth: 420 },
  toastText: { color: SIGN.bubbleText, fontWeight: '700', textAlign: 'center' },
});
