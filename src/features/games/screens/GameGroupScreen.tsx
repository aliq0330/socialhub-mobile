import * as Clipboard from 'expo-clipboard';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { VOICE_ME, VoiceSheet, type Voice } from '@/features/voice';
import { ActionMenu, Avatar, Button, Card, Icon, IconButton, ListGroup, ListRow, Notice, Sheet, Spinner, Text, TextField, Toggle } from '@/shared/components';
import { useScreenArea } from '@/shared/hooks/useScreenArea';
import { confirmAction } from '@/shared/utils/dialog';
import { ChatPanel } from '@/shared/venue/ChatPanel';
import { EmoteWheel, useEmoteWheel } from '@/shared/venue/EmoteWheel';
import { TABS_WIDTH, hudLayout } from '@/shared/venue/hudLayout';
import { useRoomOrientation } from '@/shared/venue/orientation';
import { useRoomWriter } from '@/shared/venue/RoomHud';
import { wheelGeometry } from '@/shared/venue/wheelShape';

import { useOffered } from '../hooks/offered';
import { GameThumb } from '../components/Covers';
import { CrewGamePicker } from '../components/CrewGamePicker';
import { InvitePanel } from '../components/InvitePanel';
import { CrewStage } from '../crew/CrewStage';
import { useCrewLine } from '../crew/crewVoice';
import { useCrewTalk } from '../crew/useCrewTalk';
import { notChatOnly } from '../chat/engine/kinds';
import { GAME_MANIFESTS } from '../engine/catalog';
import { CREW_MOST, crewBlocked, crewRange, crewSides, type Crew, type CrewMember } from '../engine/crews';
import { formatClock } from '../engine/sync';
import { useGameCatalog } from '../hooks/gameQueries';
import { useCrew } from '../hooks/useCrew';
import { gameName, personName } from '../labels';
import { gamesService } from '../services';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, gap: 8 },
  code: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 },
  join: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 8 },
  grow: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  root: { flex: 1, backgroundColor: t.colors.background },
  beside: { position: 'absolute' as const, top: 0, bottom: 0 },
  body: { paddingHorizontal: t.layout.screenPadding, gap: 14 },
  top: { position: 'absolute' as const, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  title: { flex: 1, minWidth: 0, color: t.colors.onPhoto, marginLeft: 2 },
  talk: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  mic: { flex: 1, minWidth: 0, height: 44, borderRadius: 22, paddingHorizontal: 14, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 8, backgroundColor: t.colors.surfaceSecondary },
  micOn: { backgroundColor: t.colors.primary },
  shade: { backgroundColor: withAlpha(t.colors.background, 0.72) },
  chatWide: { position: 'absolute' as const, right: 0, top: 0, bottom: 0 },
  center: { textAlign: 'center' as const },
  clock: { textAlign: 'center' as const, fontVariant: ['tabular-nums' as const], color: t.colors.text },
});

/** Beside the stage when the phone lies on its side. */
const PANEL = 292;
const TOP_ROW = 44;

/**
 * The group before a game (docs/GAME-GROUPS.md): up to four people on a stage as their own avatars, talking, writing and dancing. The leader picks a game
 * and two choices, everybody says ready, and then a rival side is looked for or the group's own table opens. The group stays for the next game until the
 * leader closes it.
 */
export function GameGroupScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const win = useScreenArea();
  const wide = win.width > win.height;
  const turn = useRoomOrientation(wide, useIsFocused());
  const { state, me, act, busy, error, loading } = useCrew(turn.release);
  const { crew, invites } = state;

  /* ---- where things stand: the stage above and the rest below it, or the stage at the left */
  const panel = wide ? Math.min(PANEL, Math.round(win.width * 0.4)) : 0;
  const stageWidth = wide ? win.width - panel - insets.right - 12 : win.width;
  const stageHeight = wide ? win.height : Math.round(Math.min(win.height * 0.52, insets.top + win.width * 0.98));
  const topRow = Math.max(insets.top, wide ? 8 : 0) + (wide ? 4 : 6);
  const below = win.height - stageHeight;

  /* ---- words, emotes, voice */
  const [chatting, setChatting] = useState(false);
  const talk = useCrewTalk(crew, me, chatting);
  const voice = useCrewLine((s) => s.voice);
  const [voices, setVoices] = useState(false);
  const wheelAt = useMemo(() => {
    const g = wheelGeometry(wide ? panel + 40 : win.width, win.height, wide ? topRow : stageHeight, Math.max(insets.bottom, 8));
    const centreX = wide ? win.width - insets.right - Math.max(g.radius + 16, 148) : g.centreX;
    return { ...g, centreX, tabsLeft: Math.round(centreX - TABS_WIDTH / 2) };
  }, [wide, panel, win.width, win.height, topRow, stageHeight, insets]);
  const wheel = useEmoteWheel(wheelAt, talk.emote);
  const writer = useRoomWriter(talk.say, { max: 300 });
  const layout = useMemo(() => ({ ...hudLayout(win.width, win.height, insets), chatWidth: null, chatHeight: wide ? win.height : Math.max(below, win.height * 0.46) }), [win.width, win.height, insets, wide, below]);
  const alone = !crew || crew.members.length < 2;
  const speaking = voice?.state?.speaking.map((u) => (u === VOICE_ME ? me ?? u : u));
  const faces = useMemo(() => crew?.members.map((m) => ({ id: m.userId, name: personName(m.user), avatarUrl: m.user?.avatarUrl })) ?? [], [crew?.members]);
  const people = useMemo(() => faces.map((f) => ({ userId: f.id, displayName: f.name, avatarUrl: f.avatarUrl })), [faces]);

  const [inviting, setInviting] = useState(false);
  const [person, setPerson] = useState<CrewMember | null>(null);
  const leads = !!crew && crew.leaderId === me;
  const visit = (m: CrewMember) => { if (m.user?.username) { turn.release(); router.push(ROUTES.user(m.user.username)); } };

  const talkRow = crew ? (
    <>
      {voice?.state && voice.state.line !== 'elsewhere' ? <CrewMic voice={voice} wide={wide} onPeople={() => setVoices(true)} /> : wide ? null : <View style={styles.grow} />}
      <GestureDetector gesture={wheel.drag.emoji}>
        <View collapsable={false}><IconButton icon={wheel.open ? 'close' : 'smile'} variant={wide ? 'hud' : 'solid'} label={wheel.open ? t('multiplayer.emoteWheel.closeWheel') : t('multiplayer.worldScreen.emotes')} onPress={() => wheel.toggle()} /></View>
      </GestureDetector>
      <IconButton icon="chatbubble-outline" variant={wide ? 'hud' : 'solid'} count={talk.unread} label={t('games.group.chat')} onPress={() => { wheel.close(); setChatting(true); }} />
    </>
  ) : null;

  const body = (
    <>
      {crew && !wide ? <View style={styles.talk}>{talkRow}</View> : null}
      {error ? <Notice tone="error" message={error} /> : null}
      {invites.length > 0 ? (
        <ListGroup title={t('games.home.invites')}>
          {invites.map((i) => (
            <View key={i.id}>
              <ListRow leading={<Avatar name={personName(i.sender)} userId={i.sender?.id} uri={i.sender?.avatarUrl ?? null} size={44} />} title={t('games.group.invitedBy', { name: personName(i.sender) })} subtitle={[t('games.group.people', { count: i.people }), i.gameId ? gameName(i.gameId) : null].filter(Boolean).join(' · ')} />
              <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 12 }}>
                <Button label={t('games.home.accept')} compact flex loading={busy === 'respond'} onPress={() => void act({ type: 'respond', invite: i.id, accept: true })} />
                <Button label={t('games.home.decline')} compact flex variant="secondary" disabled={busy !== null} onPress={() => void act({ type: 'respond', invite: i.id, accept: false })} />
              </View>
            </View>
          ))}
        </ListGroup>
      ) : null}
      {crew ? <Gathered crew={crew} me={me} now={state.now} act={act} busy={busy} upright={turn.release} /> : loading ? <Spinner /> : state.available ? <Start act={act} busy={busy} /> : <Notice tone="info" message={t('games.group.unavailable')} />}
    </>
  );
  const pad = { paddingBottom: Math.max(insets.bottom, 12) + 12 };

  return (
    <View style={styles.root} onLayout={win.onLayout}>
      <View style={styles.grow}>
        <CrewStage
          crew={crew} me={me} width={win.width} height={stageHeight} right={win.width - stageWidth} top={topRow + TOP_ROW + 10} base={colors.background} talk={talk} speaking={speaking}
          onInvite={crew && !crew.searching ? () => setInviting(true) : undefined} onPerson={(m) => { if (m.userId !== me) setPerson(m); }}
        />
        <ScrollView style={wide ? [styles.beside, { width: panel, right: insets.right + 12 }] : styles.grow} contentContainerStyle={[styles.body, wide ? { paddingTop: topRow, paddingHorizontal: 0 } : { paddingTop: crew ? 4 : 10 }, pad]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false}>
          {body}
        </ScrollView>
      </View>

      <View style={[styles.top, { top: topRow, left: insets.left + 14, width: stageWidth - insets.left - 28 }]} pointerEvents="box-none">
        <IconButton icon="chevron-left" variant="hud" label={t('common.shared.back')} onPress={() => { turn.release(); if (router.canGoBack()) router.back(); else router.replace(ROUTES.games); }} />
        <Text variant="heading" numberOfLines={1} accessibilityRole="header" style={styles.title}>{t('games.group.title')}</Text>
        {wide ? talkRow : null}
        {turn.available ? <IconButton icon={wide ? 'turn-portrait' : 'turn-landscape'} variant="hud" label={wide ? t('multiplayer.worldScreen.turnPortrait') : t('multiplayer.worldScreen.turnLandscape')} onPress={turn.toggle} /> : null}
      </View>

      {wheel.open ? <Pressable style={[StyleSheet.absoluteFill, wide ? { left: stageWidth } : { top: stageHeight }, styles.shade]} onPress={wheel.close} accessibilityRole="button" accessibilityLabel={t('multiplayer.emoteWheel.closeWheel')} /> : null}
      <EmoteWheel wheel={wheel} geometry={wheelAt} />
      {crew && me ? (
        <View style={wide ? [styles.chatWide, { width: Math.max(panel + 40, 320) + insets.right, paddingRight: insets.right }] : StyleSheet.absoluteFill} pointerEvents="box-none">
          <ChatPanel inline title={t('games.group.chat')} visible={chatting} onClose={() => setChatting(false)} messages={talk.lines.map((l) => ({ ...l, id: String(l.id) }))} players={people} meId={me} canModerate={false} writer={writer} onDelete={nothing} layout={layout} />
        </View>
      ) : null}

      {crew ? (
        <Sheet scroll visible={inviting} title={t('games.group.invite')} onClose={() => setInviting(false)}>
          <InvitePanel send={(id) => gamesService.crewInvite(id)} inRoom={new Set(crew.members.map((m) => m.userId))} there={t('games.group.inGroup')} />
        </Sheet>
      ) : null}
      {voice?.state && me ? <VoiceSheet visible={voices && !alone} onClose={() => setVoices(false)} voice={voice} state={voice.state} faces={faces} me={me} title={t('games.group.voice')} /> : null}
      <ActionMenu
        visible={person !== null}
        title={person ? personName(person.user) : undefined}
        onClose={() => setPerson(null)}
        actions={person ? [
          ...(person.user?.username ? [{ key: 'profile', label: t('games.group.profile'), icon: 'person-outline' as const, onPress: () => visit(person) }] : []),
          ...(leads ? [{ key: 'out', label: t('games.group.takeOut'), icon: 'close' as const, danger: true, onPress: () => void act({ type: 'remove', userId: person.userId }) }] : []),
        ] : []}
      />
    </View>
  );
}

const nothing = () => undefined;

/** The microphone of the group: closed until it is tapped, with who can be heard behind the second button. */
function CrewMic({ voice, wide, onPeople }: { voice: Voice; wide: boolean; onPeople: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const state = voice.state!;
  const on = state.mic !== 'off';
  const waiting = state.mic === 'opening' || state.line === 'connecting';
  const press = () => (state.restricted ? onPeople() : voice.setMic(!on));
  const spoken = { accessibilityRole: 'switch' as const, 'aria-checked': on, 'aria-busy': waiting, accessibilityLabel: t('voice.chat.mic'), accessibilityHint: on ? t('voice.chat.closeMic') : t('voice.chat.openMic') };
  if (wide) return <IconButton icon={on ? 'mic' : 'mic-off-outline'} variant={on ? 'solid' : 'hud'} busy={waiting} label={on ? t('voice.chat.closeMic') : t('voice.chat.openMic')} onPress={press} />;
  return (
    <>
      <Pressable {...spoken} onPress={press} style={({ pressed }) => [styles.mic, on && styles.micOn, pressed && { opacity: 0.8 }]}>
        {waiting ? <Spinner size={20} /> : <Icon name={on ? 'mic' : 'mic-off-outline'} size={20} color={on ? colors.onPrimary : colors.text} />}
        <Text variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.shrink, on && { color: colors.onPrimary }]}>{state.problem ? t(`voice.problem.${state.problem}`) : on ? t('games.group.micOn') : t('games.group.micOff')}</Text>
      </Pressable>
      <IconButton icon={state.deaf ? 'volume-mute-outline' : 'people-outline'} label={t('games.group.voice')} onPress={onPeople} />
    </>
  );
}

type Act = ReturnType<typeof useCrew>['act'];
type Busy = ReturnType<typeof useCrew>['busy'];

/** No group yet: make one, or come in with a code. */
function Start({ act, busy }: { act: Act; busy: Busy }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [code, setCode] = useState('');
  return (
    <>
      <Text variant="body" tone="secondary" style={styles.center}>{t('games.group.intro')}</Text>
      <Button label={t('games.group.create')} loading={busy === 'create'} onPress={() => void act({ type: 'create' })} />
      <View style={styles.join}>
        <View style={styles.grow}>
          <TextField label={t('games.group.joinByCode')} placeholder={t('games.home.codePlaceholder')} value={code} onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} autoCapitalize="characters" autoCorrect={false} />
        </View>
        <Button label={t('games.home.join')} variant="secondary" disabled={code.length !== 6} loading={busy === 'join'} onPress={() => void act({ type: 'join', code })} />
      </View>
    </>
  );
}

function Gathered({ crew, me, now, act, busy, upright }: { crew: Crew; me: string | null; now: string; act: Act; busy: Busy; upright: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const catalog = useGameCatalog();
  // Only games this app can show and the server offers.
  const offered = useOffered(GAME_MANIFESTS);
  const games = useMemo(() => offered.filter((g) => notChatOnly(g) && (!catalog.data?.length || catalog.data.some((c) => c.id === g.id))), [catalog.data, offered]);
  const [picking, setPicking] = useState(false);
  const [copied, setCopied] = useState(false);
  const leads = crew.leaderId === me;
  const mine = crew.members.find((m) => m.userId === me);
  const game = games.find((g) => g.id === crew.gameId);
  const sides = crewSides(crew, game);
  const blocked = crewBlocked(crew, game);
  const full = crew.members.length >= CREW_MOST;
  const wishes = crew.members.filter((m) => m.wish && m.wish !== crew.gameId);

  const leave = () => (crew.members.length === 1 ? void act({ type: 'leave' }) : confirmAction({ title: t('games.group.leave'), message: t('games.group.leaveConfirm'), confirmLabel: t('games.group.leave'), cancelLabel: t('common.shared.cancel'), destructive: true, onConfirm: () => void act({ type: 'leave' }) }));
  const close = () => confirmAction({ title: t('games.group.close'), message: t('games.group.closeConfirm'), confirmLabel: t('games.group.close'), cancelLabel: t('common.shared.cancel'), destructive: true, onConfirm: () => void act({ type: 'close' }) });
  const why = blocked === 'game' ? t('games.group.whyGame') : blocked === 'few' ? t('games.group.needs', { count: crewRange(game!)[0] }) : blocked === 'many' ? t('games.group.atMost', { count: crewRange(game!)[1] }) : blocked === 'ready' ? t('games.group.whyReady') : null;

  return (
    <>
      {/* First on the page, so that the question is seen on a small phone too. */}
      {crew.searching ? <Searching crew={crew} now={now} leads={leads} act={act} busy={busy} sides={sides} /> : null}
      {crew.room ? (
        <Card>
          <View style={{ gap: 10 }}>
            <Text variant="bodyStrong">{t('games.group.inMatch', { game: gameName(crew.room.gameId) })}</Text>
            <Button label={t('games.group.backToMatch')} onPress={() => { upright(); router.push(ROUTES.gameRoom(crew.room!.id)); }} />
          </View>
        </Card>
      ) : null}
      <Card style={{ paddingVertical: 12 }}>
        <View style={styles.code}>
          <View style={styles.grow}>
            <Text variant="caption" tone="secondary">{t('games.group.code')}</Text>
            <Text variant="heading" selectable>{crew.code}</Text>
          </View>
          <IconButton icon={copied ? 'check' : 'copy'} label={copied ? t('games.lobby.copied') : t('games.lobby.copyCode')} onPress={() => void Clipboard.setStringAsync(crew.code).then(() => setCopied(true))} />
          <IconButton icon="send" label={t('games.group.share')} onPress={() => void Share.share({ message: t('games.group.shareText', { code: crew.code }) }).catch(() => undefined)} />
        </View>
      </Card>

      <ListGroup>
        <ListRow
          leading={game ? <GameThumb gameId={game.id} size={44} /> : undefined}
          icon={game ? undefined : 'gamepad'}
          title={game ? gameName(game.id) : t('games.group.noGame')}
          subtitle={game ? (sides ? t('games.group.asTeam') : t('games.group.among')) : leads ? t('games.group.pickHint') : t('games.group.waitPick')}
          value={leads ? t('games.group.change') : t('games.group.suggestShort')}
          disabled={crew.searching}
          onPress={() => setPicking(true)}
        />
        {wishes.map((m) => (
          <ListRow key={m.userId} leading={<GameThumb gameId={m.wish!} size={44} />} title={gameName(m.wish!)} subtitle={t('games.group.wishOf', { name: m.userId === me ? t('games.results.you') : personName(m.user) })} value={leads ? t('games.group.take') : undefined} disabled={crew.searching} onPress={leads ? () => void act({ type: 'set', game: m.wish! }) : undefined} />
        ))}
      </ListGroup>

      {game?.crew ? (
        <ListGroup>
          <ListRow
            title={t('games.group.fill')}
            subtitle={full ? t('games.group.fillFull') : crew.fillSeats ? (game.crew.bots ? t('games.group.fillOn') : t('games.group.fillOnPeople')) : t('games.group.fillOff', { mine: crew.members.length, theirs: game.crew.side })}
            trailing={<Toggle value={crew.fillSeats} disabled={!leads || crew.searching || busy === 'set'} accessibilityLabel={t('games.group.fill')} onValueChange={(fill) => void act({ type: 'set', fill })} />}
          />
          {game.crew.bots ? (
            <ListRow
              title={t('games.group.bots')}
              subtitle={crew.allowBots ? t('games.group.botsOn') : t('games.group.botsOff')}
              trailing={<Toggle value={crew.allowBots} disabled={!leads || crew.searching || busy === 'set'} accessibilityLabel={t('games.group.bots')} onValueChange={(bots) => void act({ type: 'set', bots })} />}
            />
          ) : null}
        </ListGroup>
      ) : null}

      {crew.searching ? null : leads ? (
        <View style={{ gap: 8 }}>
          <Button label={sides ? t('games.group.find', { mine: sides[0], theirs: sides[1] }) : game ? t('games.group.openTable') : t('games.group.start')} disabled={blocked !== null} loading={busy === 'go'} onPress={() => void act({ type: 'go' })} />
          {why ? <Text variant="caption" tone="secondary" style={styles.center}>{why}</Text> : null}
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          <Button label={mine?.ready ? t('games.group.unready') : t('games.group.sayReady')} variant={mine?.ready ? 'secondary' : 'primary'} disabled={!game} loading={busy === 'say'} onPress={() => void act({ type: 'say', ready: !mine?.ready })} />
          <Text variant="caption" tone="secondary" style={styles.center}>{game ? (mine?.ready ? t('games.group.waitLeader') : t('games.group.readyHint')) : t('games.group.waitPick')}</Text>
        </View>
      )}

      <View style={styles.row}>
        <Button label={t('games.group.leave')} variant="ghost" flex disabled={busy !== null} onPress={leave} />
        {leads && crew.members.length > 1 ? <Button label={t('games.group.close')} variant="ghost" flex disabled={busy !== null} onPress={close} /> : null}
      </View>

      <CrewGamePicker visible={picking} crew={crew} games={games} leads={leads} onClose={() => setPicking(false)} onPick={(id) => { setPicking(false); void act(leads ? { type: 'set', game: id } : { type: 'say', wish: mine?.wish === id ? '' : id }); }} />
    </>
  );
}

/** A rival is looked for: the time, and after a while the question whether the computer may play. */
function Searching({ crew, now, leads, act, busy, sides }: { crew: Crew; now: string; leads: boolean; act: Act; busy: Busy; sides: [number, number] | null }) {
  const t = useT();
  const styles = useStyles(createStyles);
  // The server's clock at the last answer, carried on by this phone's.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const from = Date.now();
    setTick(0);
    const id = setInterval(() => setTick(Date.now() - from), 500);
    return () => clearInterval(id);
  }, [now]);
  const waited = Math.max(0, (Date.parse(now) + tick - Date.parse(crew.searchAt ?? now)) / 1000);
  return (
    <Card>
      <View style={{ gap: 12 }} accessibilityLiveRegion="polite">
        <Text variant="heading" style={styles.center}>{crew.ask ? t('games.group.askTitle') : t('games.group.searching')}</Text>
        <Text variant="title" style={styles.clock} accessibilityRole="timer">{formatClock(waited)}</Text>
        <Text variant="body" tone="secondary" style={styles.center}>{crew.ask ? (leads ? t('games.group.askText') : t('games.group.askWait')) : sides ? t('games.group.sides', { mine: sides[0], theirs: sides[1] }) : ''}</Text>
        {crew.ask && leads ? (
          <View style={styles.row}>
            <Button label={t('games.group.askYes')} flex loading={busy === 'answer'} onPress={() => void act({ type: 'answer', computer: true })} />
            <Button label={t('games.group.askNo')} flex variant="secondary" disabled={busy !== null} onPress={() => void act({ type: 'answer', computer: false })} />
          </View>
        ) : null}
        <Button label={t('games.group.stop')} variant="ghost" loading={busy === 'stop'} onPress={() => void act({ type: 'stop' })} />
      </View>
    </Card>
  );
}
