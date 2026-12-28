import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useIsModuleAvailable } from '@/core/modules';
import { useStyles, type Theme } from '@/core/theme';
import { VOICE_ME, VoiceSheet, useVoice, type VoiceFace } from '@/features/voice';
import { ActionMenu, Avatar, Button, IconButton, Text, type MenuAction } from '@/shared/components';
import { PadBar, PadButton, type HudStep } from '@/shared/venue/Pad';
import type { HudAction } from '@/shared/venue/RoomHud';

import { PARTY_SEATS, isStaff, seatOf, tapOnFree, voiceStamp, type RoomSeats, type SeatAct, type SeatView } from '../engine/seats';
import type { useRoomSeats } from '../hooks/useRoomSeats';

import { SeatBar } from './SeatBar';
import { Sheet } from './Sheet';

const createStyles = (_t: Theme) => ({
  person: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, minHeight: 60 },
  grow: { flex: 1, minWidth: 0 },
  held: { opacity: 0.6 },
});
const OFFER_MS = 20_000;
const NOBODY: ReadonlySet<string> = new Set();

interface TalkRoom {
  id: string;
  me: string;
  venueId: string;
  live: boolean;
  /** I am in the room (not while it is being joined). */
  inside: boolean;
  /** I am here as a spectator. */
  ghost: boolean;
  /** Everybody whose voice could be heard, spectators included. */
  people: number;
  faces: readonly VoiceFace[];
  state: ReturnType<typeof useRoomSeats>;
  /** A film is on. */
  showing: boolean;
  wide: boolean;
  /** Width the row of seats may take. */
  width: number;
  toast: (text: string) => void;
  onPerson: (id: string) => void;
  /** From spectator into the room; null while that is under way. */
  enter: (() => void) | null;
}

interface Talk {
  /** The row of seats; null where there are none. */
  bar: ReactNode;
  /** My microphone, or the way to a seat; for a spectator the way into the room. */
  mic: ReactNode;
  /** The way into the room as the big button for the right thumb. */
  steps: readonly HudStep[];
  /** For a moment after a film begins or ends: silence the seats, or open them again. */
  offer: ReactNode;
  overlay: ReactNode;
  menu: HudAction[];
  speaking: ReadonlySet<string>;
  /** What whoever keeps order may do with somebody's seat, for their card. */
  seatActions: (userId: string) => MenuAction[];
}

/** Whoever would like to talk, first come first. */
function Hands({ seats, onYes, onNo }: { seats: RoomSeats; onYes: (id: string) => void; onNo: (id: string) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  if (seats.hands.length === 0) return <Text tone="secondary">{t('multiplayer.seats.noHands')}</Text>;
  return seats.hands.map((p) => (
    <View key={p.id} style={styles.person}>
      <Avatar name={p.name} userId={p.id} uri={p.avatarUrl} size={44} />
      <Text variant="bodyStrong" numberOfLines={1} style={styles.grow}>{p.name}</Text>
      <Button compact label={t('multiplayer.seats.yes')} onPress={() => onYes(p.id)} />
      <IconButton icon="close" label={t('multiplayer.seats.no', { name: p.name })} onPress={() => onNo(p.id)} />
    </View>
  ));
}

/**
 * Who talks in a room (docs/PLACES.md §2, docs/VOICE.md §9): the seats, my microphone, asking to talk, and the order kept by the owner and the helpers.
 * The database decides who may be heard and the voice server asks it; here one only sees and presses.
 */
export function useRoomTalk({ id, me, venueId, live, inside, ghost, people, faces, state: { seats, act, rules }, showing, wide, width, toast, onPerson, enter }: TalkRoom): Talk {
  const t = useT();
  const styles = useStyles(createStyles);
  const available = useIsModuleAvailable('voice') && live;
  const voice = useVoice({ kind: 'room', id, here: available && inside && seats !== null, others: people > 1, stamp: `${ghost}:${voiceStamp(seats, me)}` });
  const { state, setMic } = voice;
  const [sheet, setSheet] = useState<'none' | 'voice' | 'hands' | 'seat'>('none');
  const [picked, setPicked] = useState<SeatView | null>(null);
  const [busy, setBusy] = useState(false);

  const mine = seatOf(seats, me);
  const staff = isStaff(seats, me);
  const wedding = venueId === 'wedding-registry-office';
  const asked = !!seats?.hands.some((p) => p.id === me);
  const heard = state?.speaking;
  const speaking = useMemo(() => (heard?.length ? new Set(heard.map((u) => (u === VOICE_ME ? me : u))) : NOBODY), [heard, me]);

  // ---- what is said once when it changes
  const before = useRef<{ seat: number | null; muted: boolean; hands: number } | null>(null);
  const seat = mine?.n ?? null;
  const muted = mine?.muted ?? false;
  const hands = seats?.hands.length ?? 0;
  const known = seats !== null;
  useEffect(() => {
    if (!known) return;
    const was = before.current;
    before.current = { seat, muted, hands };
    if (!was) return;
    if (seat !== null && was.seat === null) toast(t('multiplayer.seats.took'));
    if (seat === null && was.seat !== null) {
      setMic(false);
      if (!ghost) toast(t('multiplayer.seats.down'));
    }
    if (muted && !was.muted) toast(t('multiplayer.seats.mutedYou'));
    if (staff && hands > was.hands) toast(t('multiplayer.seats.hands', { count: hands }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only these say something
  }, [known, seat, muted, hands, staff]);

  const [offered, setOffered] = useState(false);
  const shown = useRef(showing);
  useEffect(() => {
    if (shown.current === showing) return undefined;
    shown.current = showing;
    setOffered(true);
    const timer = setTimeout(() => setOffered(false), OFFER_MS);
    return () => clearTimeout(timer);
  }, [showing]);

  const press = async (what: SeatAct, target?: string, n?: number) => {
    setBusy(true);
    const problem = await act(what, target, n);
    setBusy(false);
    if (problem) toast(problem);
    else if (what === 'ask') toast(t('multiplayer.seats.askedToast'));
    else if (what === 'unask') toast(t('multiplayer.seats.unasked'));
  };
  /** The next free seat, or a raised hand. */
  const wantToTalk = () => {
    if (!seats) return;
    if (asked) return void press('unask');
    void press(seats.free || staff ? 'take' : 'ask');
  };
  const onSeat = (s: SeatView) => {
    if (!seats) return;
    if (s.state === 'taken') {
      if (s.who.id !== me) return onPerson(s.who.id);
      setPicked(s);
      return setSheet('seat');
    }
    if (ghost) return toast(t('multiplayer.errors.watchingOnly'));
    if (staff && !(wedding && s.n <= PARTY_SEATS)) {
      setPicked(s);
      return setSheet('seat');
    }
    if (s.state === 'locked') return toast(t('multiplayer.seats.isLocked'));
    const what = tapOnFree(seats, me, s.n, wedding);
    if (what === 'reserved') return toast(t('multiplayer.seats.reserved'));
    void press(what === 'asked' ? 'unask' : what, undefined, what === 'take' ? s.n : undefined);
  };
  const seatMenu: MenuAction[] = !picked || !seats ? []
    : picked.state === 'taken' ? [{ key: 'leave', icon: 'exit-outline', label: t('multiplayer.seats.leave'), onPress: () => void press('leave') }]
    : picked.state === 'locked' ? [{ key: 'unlock', icon: 'lock-open-outline', label: t('multiplayer.seats.unlock'), onPress: () => void press('unlock', undefined, picked.n) }]
    : [
        { key: 'here', icon: 'mic-outline', label: t('multiplayer.seats.here'), onPress: () => void press('take', undefined, picked.n) },
        ...(picked.n > 1 ? [{ key: 'lock', icon: 'lock' as const, label: t('multiplayer.seats.lock'), onPress: () => void press('lock', undefined, picked.n) }] : []),
      ];
  const seatActions = (userId: string): MenuAction[] => {
    if (!seats || seats.seats === 0 || !staff || userId === me) return [];
    const s = seatOf(seats, userId);
    // a helper keeps order among the guests, not over the owner or the other helper
    if (s && seats.host !== me && isStaff(seats, userId)) return [];
    if (!s) return [{ key: 'give', icon: 'mic-outline', label: t('multiplayer.seats.give'), onPress: () => void press('give', userId) }];
    return [
      { key: 'mute', icon: s.muted ? 'mic-outline' : 'mic-off-outline', label: t(s.muted ? 'multiplayer.seats.unmute' : 'multiplayer.seats.mute'), onPress: () => void press(s.muted ? 'unmute' : 'mute', userId) },
      { key: 'off', icon: 'exit-outline', label: t('multiplayer.seats.off'), onPress: () => void press('off', userId) },
    ];
  };

  // ---- the button
  const everybody = seats?.seats === 0;
  const on = !!state && state.mic !== 'off';
  const held = on && !state.say;
  const waiting = state?.mic === 'opening' || state?.line === 'connecting';
  const tapMic = () => {
    if (muted) return toast(t('multiplayer.seats.mutedYou'));
    if (seats?.hush) return toast(t('multiplayer.seats.hushed'));
    if (seats?.ceremony && (seat ?? 0) > PARTY_SEATS) return toast(t('multiplayer.seats.ceremony'));
    if (!state) return toast(t(people > 1 ? 'multiplayer.seats.noVoice' : 'multiplayer.seats.alone'));
    if (state.restricted) return setSheet('voice');
    setMic(!on);
  };
  const problem = state?.problem ?? null;
  useEffect(() => {
    if (problem) toast(t(`voice.problem.${problem}`));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per problem
  }, [problem]);

  let mic: ReactNode = null;
  if (seats && ghost) mic = <PadButton icon="walk" label={t('multiplayer.watch.enter')} onPress={() => enter?.()} />;
  else if (seats && (everybody || mine)) {
    mic = (
      <View style={(held || (waiting && state !== null)) && styles.held}>
        <PadButton icon={on ? 'mic' : 'mic-off-outline'} on={on} label={on ? t('voice.chat.closeMic') : t('voice.chat.openMic')} onPress={tapMic} />
      </View>
    );
  } else if (seats) {
    const label = asked ? t('multiplayer.seats.asked') : seats.free || staff ? t('multiplayer.seats.talk') : t('multiplayer.seats.ask');
    const icon = asked ? ('check' as const) : seats.free || staff ? ('mic-outline' as const) : ('hand' as const);
    mic = wide ? <PadButton icon={icon} label={label} onPress={wantToTalk} /> : <PadBar step={{ icon, label, disabled: busy, onPress: wantToTalk }} />;
  }

  return {
    bar: seats && seats.seats > 0 ? <SeatBar seats={seats} width={width} names={!wide} speaking={speaking} hands={staff && hands > 0 ? hands : null} onSeat={onSeat} onHands={() => setSheet('hands')} /> : null,
    mic,
    steps: seats && ghost ? [{ key: 'enter', main: true, icon: 'walk', label: t('multiplayer.watch.enter'), disabled: !enter, onPress: () => enter?.() }] : [],
    speaking,
    seatActions,
    menu: [
      ...(staff && seats && seats.seats > 0 ? [{ key: 'hush', icon: seats.hush ? ('mic-outline' as const) : ('mic-off-outline' as const), label: t(seats.hush ? 'multiplayer.seats.unhush' : 'multiplayer.seats.hush'), onPress: () => void rules({ hush: !seats.hush }).then((p) => p && toast(p)) }] : []),
      ...(state ? [{ key: 'voice', icon: 'volume-high-outline' as const, label: t('voice.chat.title'), onPress: () => setSheet('voice') }] : []),
    ],
    offer: offered && staff && seats && seats.seats > 0 && seats.hush !== showing ? <PadBar step={{ icon: showing ? 'mic-off' : 'mic', label: t(showing ? 'multiplayer.seats.hush' : 'multiplayer.seats.unhush'), onPress: () => void rules({ hush: showing }).then((p) => p && toast(p)) }} /> : null,
    overlay: (
      <>
        {state ? <VoiceSheet visible={sheet === 'voice'} onClose={() => setSheet('none')} voice={voice} state={state} faces={faces} me={me} /> : null}
        <ActionMenu visible={sheet === 'seat'} title={t('multiplayer.seats.title')} actions={seatMenu} onClose={() => setSheet('none')} />
        <Sheet scroll visible={sheet === 'hands'} title={t('multiplayer.seats.handsTitle')} onClose={() => setSheet('none')}>
          {seats ? <Hands seats={seats} onYes={(who) => void press('give', who)} onNo={(who) => void press('off', who)} /> : null}
        </Sheet>
      </>
    ),
  };
}
