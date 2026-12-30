import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { GameLookProvider, useStyles, type Theme } from '@/core/theme';
import { useCurrentUserId } from '@/features/account/public';
import { Button, EmptyState, IconButton, Spinner, Text } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { gameLook } from '../../games/looks';
import { MatchDesk } from '../../kit/talk/MatchDesk';
import { gameRegistry } from '../../games/registry';
import { gameName, personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import { EndPanel } from '../components/EndPanel';
import { StartPanel } from '../components/StartPanel';
import { chatGame } from '../engine/kinds';
import { pictureSnapshot } from '../engine/wire';
import { useChatMatch, useStartChatGame, useTape } from '../hooks/useChatGames';
import { useReplay } from '../hooks/useReplay';
import { gameWords } from '../open';

const createStyles = (t: Theme) => ({
  sheet: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, overflow: 'hidden' as const, borderTopLeftRadius: 32, borderTopRightRadius: 32, backgroundColor: t.colors.background },
  ground: { flex: 1, backgroundColor: t.colors.background },
  grabber: { alignSelf: 'center' as const, width: 40, height: 5, borderRadius: 3, marginTop: 8, backgroundColor: t.colors.border },
  middle: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 16, padding: 24 },
  corner: { position: 'absolute' as const, right: 24, top: 35 },
  sign: { position: 'absolute' as const, left: 16, right: 16, bottom: 20, gap: 10, alignItems: 'center' as const },
  pill: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 20, backgroundColor: t.colors.surface },
});

/** One game of a chat, in a high sheet over that chat: the start, the match itself, how it ended; or somebody's finished round once more (docs/CHAT-GAMES.md). */
export function ChatGameScreen({ messageId, watch }: { messageId: string; watch?: string }) {
  useNoSwipeBack();
  return watch ? <Watch key={watch} messageId={messageId} userId={watch} /> : <Play messageId={messageId} />;
}

const back = () => (router.canGoBack() ? router.back() : router.replace(ROUTES.messages));

/** The sheet: it comes up over the chat and goes down again. The game inside is told that it has only this part of the screen. */
function OverChat({ gameId, onLeave, leaving, children }: { gameId: string | null; onLeave(): void; leaving: boolean; children: ReactNode }) {
  // The look inside the frame: it arrives with the game, and the sheet must not start again then.
  return (
    <Frame onLeave={onLeave} leaving={leaving}>
      <GameLookProvider look={gameId ? gameLook(gameId) : null}><Ground>{children}</Ground></GameLookProvider>
    </Frame>
  );
}

function Ground({ children }: { children: ReactNode }) {
  const styles = useStyles(createStyles);
  return <View style={styles.ground}><View style={styles.grabber} />{children}</View>;
}

/** How high the sheet is, and with it where its content begins (under the grabber). */
function useSheet(): { height: number; keyboardTop: number } {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [top] = useState(insets.top); // inside the sheet the inset is another one
  const height = Math.round(window.height - Math.max(top, 12) - (window.height > 700 ? 44 : 10));
  return { height, keyboardTop: window.height - height + 13 };
}

function Frame({ onLeave, leaving, children }: { onLeave(): void; leaving: boolean; children: ReactNode }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { height } = useSheet();
  const reduce = useReducedMotion();
  const up = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    up.value = withTiming(leaving ? 0 : 1, { duration: reduce ? 0 : leaving ? 200 : 280, easing: leaving ? Easing.in(Easing.cubic) : Easing.out(Easing.cubic) }, (done) => {
      if (done && leaving) scheduleOnRN(back);
    });
  }, [leaving, reduce, up]);
  const leave = useRef(onLeave);
  useEffect(() => { leave.current = onLeave; });
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { leave.current(); return true; });
    return () => sub.remove();
  }, []);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - up.value) * height }] }));
  const veil = useAnimatedStyle(() => ({ opacity: up.value }));
  const inside = useMemo(() => ({ ...insets, top: 4 }), [insets]);
  return (
    <View style={{ flex: 1 }}>
      <Animated.View style={[StyleSheet.absoluteFill, veil]}><Veil label={t('common.shared.close')} onPress={onLeave} /></Animated.View>
      <Animated.View style={[styles.sheet, { height }, slide]}>
        <SafeAreaInsetsContext.Provider value={inside}>{children}</SafeAreaInsetsContext.Provider>
      </Animated.View>
    </View>
  );
}

function Veil({ label, onPress }: { label: string; onPress(): void }) {
  const styles = useStyles((t: Theme) => ({ veil: { flex: 1, backgroundColor: t.colors.overlay } }));
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.veil} />;
}

function Middle({ text, children }: { text?: string; children?: ReactNode }) {
  const styles = useStyles(createStyles);
  return <View style={styles.middle}><Spinner size={34} />{text ? <Text variant="bodyStrong">{text}</Text> : null}{children}</View>;
}

function Play({ messageId }: { messageId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const me = useCurrentUserId();
  const match = useChatMatch(messageId);
  const { picture, begin } = match;
  const card = picture?.card ?? null;
  const play = picture?.play ?? null;
  const again = useStartChatGame(card?.conversationId ?? '');
  const { keyboardTop } = useSheet();
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const close = () => setLeaving(true);
  const module = card ? gameRegistry.get(card.gameId)?.module : undefined;

  // A duel is dealt by whoever opens it first; a round of my own waits for the button, because its clock starts with it.
  const dealing = card?.kind === 'turn' && card.canPlay && !play;
  const dealt = useRef(false);
  useEffect(() => {
    if (!dealing || dealt.current) return;
    dealt.current = true;
    void begin().then((code) => { if (code) { dealt.current = false; setError(gameErrorText(code)); } });
  }, [dealing, begin]);

  // The last move and the winner's moment stay on the screen before the numbers, for who saw the end.
  const finished = play?.done === true || card?.status === 'over' || card?.status === 'void';
  const saw = useRef(false);
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    if (play && !finished) saw.current = true;
    if (!finished) return;
    const id = setTimeout(() => setEnded(true), saw.current && play?.done ? Math.min(6000, module?.finaleMs ?? 0) : 500);
    return () => clearTimeout(id);
  }, [finished, play, module]);

  const people = useMemo(() => (card?.seats ?? []).flatMap((s) => s.person ?? []), [card]);
  const snapshot = useMemo(() => {
    const mine = people.find((p) => p.id === me);
    return card && play && me ? pictureSnapshot(card.messageId, card.gameId, chatGame(card.gameId)?.settings ?? {}, mine ?? { id: me, username: '', displayName: null, avatarUrl: null }, people, play) : null;
  }, [card, play, me, people]);

  const leave = () => {
    // Only a round with a running clock is worth a question.
    if (card?.kind !== 'solo' || !play || finished) return close();
    confirmAction({ title: t('games.inChat.leaveTitle'), message: t('games.inChat.leaveText'), confirmLabel: t('games.play.leave'), cancelLabel: t('common.shared.cancel'), destructive: true, onConfirm: close });
  };
  const rematch = () => {
    if (!card) return;
    setError(null);
    again.mutate({ gameId: card.gameId, words: gameWords(gameName(card.gameId)), topic: card.topic }, {
      onError: (e) => setError(e.message),
      // In a group a duel waits in the chat for whoever takes it.
      onSuccess: (id) => (card.kind === 'turn' && card.group ? close() : router.replace(ROUTES.chatGame(id))),
    });
  };

  let body: ReactNode;
  if (!card) body = match.error ? <View style={styles.middle}><EmptyState icon="gamepad" title={match.error} actionLabel={t('common.shared.tryAgain')} onAction={match.refresh} /></View> : <Middle />;
  else if (snapshot?.session && module) {
    const Match = module.ChatView ?? module.View;
    body = (
      <View style={{ flex: 1 }}>
        <MatchDesk gameId={card.gameId} roomId={null} me={me} session={snapshot.session} people={people} playing
          // a board of the room's rules would say something wrong where the chat has its own
          scores={module.ChatView || card.gameId === 'categories' ? undefined : module.scores} chat={false}>
          <Match snapshot={snapshot} session={snapshot.session} me={me} playing={!finished} offset={match.offset} act={match.act} pending={match.pending} onLeave={leave} keyboardTop={keyboardTop} fitting />
        </MatchDesk>
        {ended ? <EndPanel card={card} me={me} busy={again.isPending} error={error} onAgain={rematch} onWatch={(id) => router.replace(ROUTES.chatGame(messageId, id))} onClose={close} /> : null}
      </View>
    );
  } else if (card.kind === 'solo' && card.canPlay) {
    body = (
      <StartPanel
        card={card} me={me} busy={match.pending} error={error}
        onStart={() => { setError(null); void begin().then((code) => { if (code) setError(gameErrorText(code)); }); }}
      />
    );
  } else if (dealing && !error) body = <Middle text={t('games.play.preparing')} />;
  else if (finished) body = <EndPanel card={card} me={me} busy={again.isPending} error={error} onAgain={rematch} onWatch={(id) => router.replace(ROUTES.chatGame(messageId, id))} onClose={close} />;
  else {
    // The other one begins, or the deal did not come through.
    const other = card.seats.find((s) => s.id !== me);
    body = (
      <View style={styles.middle}>
        <EmptyState icon="clock" title={error ?? t('games.inChat.begins', { name: personName(other?.person) })} actionLabel={error ? t('common.shared.tryAgain') : t('games.inChat.toChat')} onAction={error ? () => { setError(null); match.refresh(); } : close} />
      </View>
    );
  }
  return (
    <OverChat gameId={card?.gameId ?? null} onLeave={leave} leaving={leaving}>
      {body}
      {snapshot && module ? null : <View style={styles.corner}><IconButton icon="close" label={t('common.shared.close')} onPress={close} /></View>}
    </OverChat>
  );
}

function Watch({ messageId, userId }: { messageId: string; userId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const q = useTape(messageId, userId);
  const replay = useReplay(q.data);
  const [leaving, setLeaving] = useState(false);
  const close = () => setLeaving(true);
  const gameId = q.data?.tape.gameId ?? null;
  const module = gameId ? gameRegistry.get(gameId)?.module : undefined;
  const session = replay.snapshot?.session;
  return (
    <OverChat gameId={gameId} onLeave={close} leaving={leaving}>
      {q.isError ? <View style={styles.middle}><EmptyState icon="eye-off" title={q.error.message} actionLabel={t('games.inChat.toChat')} onAction={close} /></View> : null}
      {!q.isError && !(session && module) ? <Middle /> : null}
      {replay.snapshot && session && module ? (
        <View style={{ flex: 1 }}>
          <module.View key={session.id} snapshot={replay.snapshot} session={session} me={null} playing={false} offset={replay.offset} act={async () => 'not_a_player'} pending={false} onLeave={close} fitting />
          <View pointerEvents="box-none" style={styles.sign}>
            <View style={styles.pill}><Text variant="captionStrong">{t('games.inChat.watching', { name: personName(q.data?.person) })}</Text></View>
            {replay.ended ? (
              <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
                <Button flex variant="secondary" icon="refresh" label={t('games.inChat.watchAgain')} onPress={replay.again} />
                <Button flex label={t('games.inChat.toChat')} onPress={close} />
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
    </OverChat>
  );
}
