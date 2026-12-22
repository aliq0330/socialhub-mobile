import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { ActionMenu, Button, Sheet, Text, type MenuAction } from '@/shared/components';

import { useLandscape } from '../client/orientation.ts';
import { useTableView } from '../client/tableViewPref.ts';
import { currentSession, setSession, useSessionHandle, useSessionState } from '../client/host.ts';
import type { Seat } from '../engine/types.ts';
import { TABLE_ART } from '../components/art.ts';
import { OkeySkinProvider } from '../components/skin.ts';
import { AssistSheet, ChatSheet, ResultSheet, SeatSheet } from '../components/TableSheets.tsx';
import { TableView } from '../components/TableView.tsx';
import { WaitingRoom } from '../components/WaitingRoom.tsx';

/** Seconds a short error message stays on the table. */
const ERROR_MS = 2600;

/** The Okey table screen: waiting room before the game, the landscape table during it, the result sheets after each hand. */
export function OkeyTableScreen() {
  return <OkeySkinProvider><Table /></OkeySkinProvider>;
}

function Table() {
  const t = useT();
  const { colors } = useTheme();
  const session = useSessionHandle();
  const state = useSessionState();
  const ready = useLandscape();
  const [menu, setMenu] = useState(false);
  const [chat, setChat] = useState(false);
  const [assist, setAssist] = useState(false);
  const [seat, setSeat] = useState<Seat | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const left = useRef(false);
  const tableMode = useTableView((s) => s.mode);
  const setTableMode = useTableView((s) => s.setMode);

  // the 2D/3D choice saved on this phone
  useEffect(() => { void useTableView.getState().load(); }, []);

  // No session (the app was reopened on this route): back to the lobby.
  useEffect(() => { if (!session) router.replace(ROUTES.okey); }, [session]);

  // Leaving the screen by any way (back gesture, closed room) ends the seat on the server: the seat is then taken over by a computer player.
  useEffect(() => () => {
    const s = currentSession();
    if (s && !left.current) s.leave();
    setSession(null);
  }, []);

  // Sending the app to the background is "away", not "left": the seat stays, the server only knows the phone is not in front.
  useEffect(() => {
    if (!session) return undefined;
    const sub = AppState.addEventListener('change', (next) => session.presence(next === 'active' ? 'online' : 'away'));
    return () => sub.remove();
  }, [session]);

  // Short messages for refused moves and the like.
  useEffect(() => {
    if (!state.error) return undefined;
    setToast(errorText(t, state.error));
    const h = setTimeout(() => setToast(null), ERROR_MS);
    return () => clearTimeout(h);
  }, [state.errorSeq, state.error, t]);

  const leave = () => {
    left.current = true;
    session?.leave();
    setSession(null);
    router.replace(ROUTES.okey);
  };

  const closed = state.phase === 'closed' || state.closedReason !== null;
  const playing = state.room?.status === 'playing' || state.room?.status === 'finished';

  const menuActions: MenuAction[] = [
    tableMode === '3d'
      ? { key: 'view', label: t('okey.menu.view2d'), icon: 'grid-outline', onPress: () => setTableMode('2d') }
      : { key: 'view', label: t('okey.menu.view3d'), icon: 'cube-outline', onPress: () => setTableMode('3d') },
    { key: 'leave', label: t('okey.menu.leave'), icon: 'exit-outline', danger: true, onPress: () => setConfirmLeave(true) },
  ];

  if (!session) return <View style={[styles.fill, { backgroundColor: TABLE_ART.bgB }]} />;
  if (!ready) return <View style={[styles.fill, { backgroundColor: TABLE_ART.bgB }]} />;

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      {state.room && state.room.status === 'lobby' ? (
        <WaitingRoom session={session} state={state} onLeave={leave} />
      ) : playing && state.view ? (
        <TableView session={session} state={state} onMenu={() => setMenu(true)} onChat={() => setChat(true)} onAssist={() => setAssist(true)} onSeat={setSeat} />
      ) : (
        <View style={[styles.fill, styles.center, { backgroundColor: TABLE_ART.bgB }]}>
          <Text variant="body" style={{ color: TABLE_ART.text }}>{state.phase === 'error' ? t('okey.status.error') : t('okey.status.connecting')}</Text>
          <Button label={t('okey.wait.leave')} variant="ghost" onPress={leave} />
        </View>
      )}

      {toast ? (
        <View pointerEvents="none" style={styles.toastWrap}>
          <View style={styles.toast}><Text variant="caption" style={styles.toastText}>{toast}</Text></View>
        </View>
      ) : null}
      {state.link === 'reconnecting' ? (
        <View pointerEvents="none" style={styles.toastWrap}><View style={styles.toast}><Text variant="caption" style={styles.toastText}>{t('okey.status.reconnecting')}</Text></View></View>
      ) : null}

      <ActionMenu visible={menu} title={t('okey.menu.title')} actions={menuActions} onClose={() => setMenu(false)} />
      <ChatSheet visible={chat} onClose={() => setChat(false)} session={session} state={state} />
      <AssistSheet visible={assist} onClose={() => setAssist(false)} session={session} state={state} />
      <SeatSheet seat={seat} onClose={() => setSeat(null)} state={state} />
      <ResultSheet session={session} state={state} onLeave={leave} />
      <Sheet visible={confirmLeave} title={t('okey.leave.title')} onClose={() => setConfirmLeave(false)}>
        <View style={{ gap: 12 }}>
          <Text variant="body">{state.local ? t('okey.leave.local') : t('okey.leave.online')}</Text>
          <Button label={t('okey.leave.confirm')} onPress={leave} />
          <Button label={t('okey.leave.stay')} variant="ghost" onPress={() => setConfirmLeave(false)} />
        </View>
      </Sheet>
      <Sheet visible={closed} title={t('okey.closed.title')} onClose={leave}>
        <View style={{ gap: 12 }}>
          <Text variant="body">{state.closedReason === 'kicked' ? t('okey.closed.kicked') : state.closedReason === 'replaced' ? t('okey.closed.replaced') : t('okey.closed.room')}</Text>
          <Button label={t('okey.closed.back')} onPress={leave} />
        </View>
      </Sheet>
    </View>
  );
}

function errorText(t: ReturnType<typeof useT>, e: string): string {
  const map: Record<string, string> = {
    bad_action: t('okey.err.bad_action'), not_your_turn: t('okey.err.not_your_turn'), wrong_phase: t('okey.err.wrong_phase'), game_over: t('okey.err.game_over'),
    tile_not_in_hand: t('okey.err.tile_not_in_hand'), pile_empty: t('okey.err.pile_empty'), no_discard: t('okey.err.no_discard'), not_winning: t('okey.err.not_winning'),
    not_allowed_in_mode: t('okey.err.not_allowed_in_mode'), invalid_group: t('okey.err.invalid_group'), below_limit: t('okey.err.below_limit'),
    pairs_below_limit: t('okey.err.pairs_below_limit'), must_open_with_taken_tile: t('okey.err.must_open_with_taken_tile'), keep_one_tile: t('okey.err.keep_one_tile'), must_use_taken_tile: t('okey.err.must_use_taken_tile'), nothing_to_take_back: t('okey.err.nothing_to_take_back'),
    not_opened: t('okey.err.not_opened'), cannot_add: t('okey.err.cannot_add'), pair_opener: t('okey.err.pair_opener'), already_opened_by_pairs: t('okey.err.already_opened_by_pairs'),
    duplicate_tile: t('okey.err.duplicate_tile'), assist_disabled: t('okey.err.assist_disabled'), rate_limited: t('okey.err.rate_limited'), bad_rack: t('okey.err.bad_rack'),
    auth_required: t('okey.err.auth_required'), no_room: t('okey.err.no_room'), room_full: t('okey.err.room_full'), room_started: t('okey.err.room_started'),
    seat_taken: t('okey.err.seat_taken'), not_host: t('okey.err.not_host'), cannot_start: t('okey.err.cannot_start'), bad_config: t('okey.err.bad_config'),
    busy: t('okey.err.busy'), text_too_long: t('okey.err.text_too_long'), bad_version: t('okey.err.bad_version'), server_closing: t('okey.err.server_closing'),
  };
  return map[e] ?? t('okey.err.generic');
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', gap: 12 },
  toastWrap: { position: 'absolute', left: 0, right: 0, top: 52, alignItems: 'center' },
  toast: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, backgroundColor: TABLE_ART.text, maxWidth: 420 },
  toastText: { color: TABLE_ART.bg, fontWeight: '700', textAlign: 'center' },
});
