import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { StyleSheet, View } from 'react-native';

import { GameLookProvider } from '@/core/theme';
import { useEconomyMe, useRoomGifts } from '@/features/rewards';

import type { Person, RoomGift, SessionSnapshot } from '../../engine/types';
import { gameLook } from '../../games/looks';
import { newActionId } from '../../services';
import type { ScoreSource } from '../score/types';
import { isComputer } from '../score/rows';
import { MatchScores } from '../score/MatchScores';

import { Combo } from './combo';
import { DeskContext, createDeskStore, type Desk } from './desk';
import { GiftBanners } from './GiftBanners';
import { MatchChat } from './MatchChat';
import { PersonCard } from './PersonCard';
import type { LocalTalk } from './local';
import type { FeedPlaces } from './place';
import { LocalTalkContext } from './useMatchChat';

/**
 * What every match has besides the game itself (docs/MATCH-TALK.md): the scoreboard, the written chat and the card of a person with gifts. It lies around the
 * game's screens as a plain layer, never as a window of its own (a second window turns a phone upright again).
 */
export function MatchDesk({ gameId, roomId, me, session, people, scores, chat, local, feed, playing, gift, children }: {
  gameId: string;
  /** The room on the server; null in a match against the computer. */
  roomId: string | null;
  me: string | null;
  session: SessionSnapshot | null;
  people: readonly Person[];
  scores?: ScoreSource;
  /** The desk's own chat is shown (not in a game that has one of its own, nor in the lobby). */
  chat: boolean;
  /** Against the computer: the chat that stays on this phone, and who writes in it. */
  local?: { talk: LocalTalk; me: Person };
  feed?: FeedPlaces;
  playing: boolean;
  gift?: RefObject<((g: RoomGift) => void) | null>;
  children: ReactNode;
}) {
  const [store] = useState(createDeskStore);
  const [live] = useState<Desk['live']>(() => ({ read: null }));
  const holds = useRef(new Set<object>());
  const [released, setReleased] = useState(0);
  const known = useRef<ReadonlyMap<string, Person>>(new Map());
  known.current = useMemo(() => new Map([...people, ...(session?.players ?? [])].map((p) => [p.id, p])), [people, session?.players]);

  const online = roomId !== null;
  const hasScores = playing && scores !== undefined;
  const hasChat = (online || local !== undefined) && playing && chat;
  const desk = useMemo<Desk>(() => ({
    store, live, scores: hasScores, chat: hasChat,
    person: (who) => {
      const p = typeof who === 'string' ? known.current.get(who) : who;
      if (online && p && !isComputer(p.id)) store.setState({ person: p });
    },
    hold: (key, on) => {
      if (on) holds.current.add(key); else if (holds.current.delete(key) && holds.current.size === 0) setReleased((n) => n + 1);
    },
  }), [store, live, hasScores, hasChat, online]);
  // Another match or another screen: nothing stays open over it (a person's card may, it belongs to nobody's match).
  useEffect(() => { store.setState({ score: false, chat: false }); }, [store, playing, session?.id]);

  return (
    <LocalTalkContext.Provider value={local ?? null}>
    <DeskContext.Provider value={desk}>
      {children}
      <GameLookProvider over look={gameLook(gameId)}>
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {hasChat ? <MatchChat roomId={roomId ?? ''} me={me} desk={desk} place={feed} version={session?.version ?? 0} /> : null}
          {hasScores && session ? <MatchScores gameId={gameId} desk={desk} source={scores} session={session} me={me} holds={holds} released={released} /> : null}
          {online ? <Gifts roomId={roomId} me={me} desk={desk} known={known} gift={gift} /> : null}
        </View>
      </GameLookProvider>
    </DeskContext.Provider>
    </LocalTalkContext.Provider>
  );
}

/** The card and the gifts keep running while the card is closed: a row that was tapped is booked to its end. */
function Gifts({ roomId, me, desk, known, gift }: { roomId: string; me: string | null; desk: Desk; known: RefObject<ReadonlyMap<string, Person>>; gift?: RefObject<((g: RoomGift) => void) | null> }) {
  const { send, done } = useRoomGifts(roomId);
  const purse = useEconomyMe().data?.wallet.balance;
  const [, draw] = useState(0);
  const tools = useRef({ send, done });
  tools.current = { send, done };
  const [combo, setCombo] = useState<Combo | null>(null);
  useEffect(() => {
    const c = new Combo({ send: (to, id, total, request) => tools.current.send(to, id, total, request), done: () => tools.current.done(), changed: () => draw((n) => n + 1), newId: newActionId });
    setCombo(c);
    return () => c.close();
  }, [roomId]);
  useEffect(() => { if (purse !== undefined && combo) { combo.wallet(purse); draw((n) => n + 1); } }, [combo, purse]);
  return (
    <>
      <GiftBanners gift={gift} known={known} me={me} />
      {combo ? <PersonCard desk={desk} me={me} combo={combo} /> : null}
    </>
  );
}
