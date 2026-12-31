import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useT } from '@/core/i18n';
import { ActionMenu, Button, Text, type MenuAction } from '@/shared/components';

import type { TableHand, TableState } from '../client/table.ts';
import { useTableView } from '../client/tableViewPref.ts';
import type { Seat } from '../engine/types.ts';
import { TABLE_ART } from './art.ts';
import { errorText } from './labels.ts';
import { OkeySkinProvider } from './skin.ts';
import { AssistSheet, ResultSheet, SeatSheet } from './TableSheets.tsx';
import { TableView } from './TableView.tsx';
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
  onChat(): void;
  onSettings(): void;
}

/** The Okey table with everything that opens over it: menu, helper, a player's card, the result of a hand. Who plays and by what clock comes from outside. */
export function OkeyTable(props: OkeyTableProps) {
  return <OkeySkinProvider><Table {...props} /></OkeySkinProvider>;
}

function Table({ state, hand, settled, refused, pause, onNext, onBack, onLeave, onChat, onSettings }: OkeyTableProps) {
  const t = useT();
  const [menu, setMenu] = useState(false);
  const [assist, setAssist] = useState(false);
  const [seat, setSeat] = useState<Seat | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const mode = useTableView((s) => s.mode);
  const setMode = useTableView((s) => s.setMode);
  const now = useNow(pause !== null, 500);

  // the 2D/3D choice saved on this phone
  useEffect(() => { void useTableView.getState().load(); }, []);

  useEffect(() => {
    if (!refused) return undefined;
    setToast(errorText(t, refused.code));
    const h = setTimeout(() => setToast(null), ERROR_MS);
    return () => clearTimeout(h);
  }, [refused, t]);

  if (!settled) return <View style={[styles.fill, { backgroundColor: TABLE_ART.bgB }]} />;

  const actions: MenuAction[] = [
    mode === '3d'
      ? { key: 'view', label: t('okey.menu.view2d'), icon: 'grid-outline', onPress: () => setMode('2d') }
      : { key: 'view', label: t('okey.menu.view3d'), icon: 'cube-outline', onPress: () => setMode('3d') },
    ...(state.view.config.assisted && !state.watching ? [{ key: 'assist', label: t('okey.assist.more'), icon: 'bulb-outline' as const, onPress: () => { setTimeout(() => setAssist(true), 50); } }] : []),
    { key: 'settings', label: t('arcade.kit.settings'), icon: 'settings-outline', onPress: () => { /* iOS: the menu must be gone first */ setTimeout(onSettings, 50); } },
    { key: 'leave', label: t('okey.menu.leave'), icon: 'exit-outline', danger: true, onPress: onLeave },
  ];
  const line = toast ?? (state.connected ? (state.watching ? t('games.play.spectating') : null) : t('okey.status.reconnecting'));
  return (
    <View style={styles.fill}>
      <TableView hand={hand} state={state} onMenu={() => setMenu(true)} onChat={onChat} onAssist={() => setAssist(true)} onSeat={setSeat} />
      {line ? <View pointerEvents="none" style={styles.wrap}><View style={styles.toast}><Text variant="caption" style={styles.toastText}>{line}</Text></View></View> : null}
      {onBack && state.view.status === 'playing' ? (
        <View style={[styles.wrap, styles.back]} pointerEvents="box-none">
          <View style={styles.toast}><Text variant="caption" style={styles.toastText}>{t('okey.table.asleep')}</Text></View>
          <Button label={t('okey.table.wake')} icon="hand-left-outline" onPress={onBack} />
        </View>
      ) : null}
      <ActionMenu visible={menu} title={t('okey.menu.title')} actions={actions} onClose={() => setMenu(false)} />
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
  toast: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, backgroundColor: TABLE_ART.text, maxWidth: 420 },
  toastText: { color: TABLE_ART.bg, fontWeight: '700', textAlign: 'center' },
});
