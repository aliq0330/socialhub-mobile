import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Share, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { ActionMenu, Avatar, Button, Card, IconButton, ListGroup, ListRow, Notice, Screen, Sheet, Spinner, Text, TextField, Toggle } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { GameThumb } from '../components/Covers';
import { CrewGamePicker } from '../components/CrewGamePicker';
import { CrewSeats } from '../components/CrewSeats';
import { InvitePanel } from '../components/InvitePanel';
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
  center: { textAlign: 'center' as const },
  clock: { textAlign: 'center' as const, fontVariant: ['tabular-nums' as const], color: t.colors.text },
});

/**
 * The group before a game (docs/GAME-GROUPS.md): gather up to four people, the leader picks a game and two choices, everybody says ready, and then a
 * rival side is looked for or the group's own table opens. The group stays for the next game until the leader closes it.
 */
export function GameGroupScreen() {
  const t = useT();
  const { state, me, act, busy, error, loading } = useCrew();
  const { crew, invites } = state;
  return (
    <Screen gap={14}>
      {error ? <Notice tone="error" message={error} /> : null}
      {invites.length > 0 ? (
        <ListGroup title={t('games.home.invites')}>
          {invites.map((i) => (
            <View key={i.id}>
              <ListRow leading={<Avatar name={personName(i.sender)} uri={i.sender?.avatarUrl ?? null} size={44} />} title={t('games.group.invitedBy', { name: personName(i.sender) })} subtitle={[t('games.group.people', { count: i.people }), i.gameId ? gameName(i.gameId) : null].filter(Boolean).join(' · ')} />
              <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 12 }}>
                <Button label={t('games.home.accept')} compact flex loading={busy === 'respond'} onPress={() => void act({ type: 'respond', invite: i.id, accept: true })} />
                <Button label={t('games.home.decline')} compact flex variant="secondary" disabled={busy !== null} onPress={() => void act({ type: 'respond', invite: i.id, accept: false })} />
              </View>
            </View>
          ))}
        </ListGroup>
      ) : null}
      {crew ? <Gathered crew={crew} me={me} now={state.now} act={act} busy={busy} /> : loading ? <Spinner /> : state.available ? <Start act={act} busy={busy} /> : <Notice tone="info" message={t('games.group.unavailable')} />}
    </Screen>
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
      <Card>
        <View style={{ gap: 14 }}>
          <Text variant="body" tone="secondary">{t('games.group.intro')}</Text>
          <CrewSeats crew={null} me={null} />
          <Button label={t('games.group.create')} loading={busy === 'create'} onPress={() => void act({ type: 'create' })} />
        </View>
      </Card>
      <View style={styles.join}>
        <View style={styles.grow}>
          <TextField label={t('games.group.joinByCode')} placeholder={t('games.home.codePlaceholder')} value={code} onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} autoCapitalize="characters" autoCorrect={false} />
        </View>
        <Button label={t('games.home.join')} variant="secondary" disabled={code.length !== 6} loading={busy === 'join'} onPress={() => void act({ type: 'join', code })} />
      </View>
    </>
  );
}

function Gathered({ crew, me, now, act, busy }: { crew: Crew; me: string | null; now: string; act: Act; busy: Busy }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const catalog = useGameCatalog();
  // Only games this app can show and the server offers.
  const games = useMemo(() => GAME_MANIFESTS.filter((g) => !catalog.data?.length || catalog.data.some((c) => c.id === g.id)), [catalog.data]);
  const [inviting, setInviting] = useState(false);
  const [picking, setPicking] = useState(false);
  const [person, setPerson] = useState<CrewMember | null>(null);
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
      <Card>
        <View style={{ gap: 14 }}>
          <CrewSeats crew={crew} me={me} onInvite={crew.searching ? undefined : () => setInviting(true)} onPerson={leads ? (m) => { if (m.userId !== me) setPerson(m); } : undefined} />
          <View style={styles.code}>
            <View style={styles.grow}>
              <Text variant="caption" tone="secondary">{t('games.group.code')}</Text>
              <Text variant="heading" selectable>{crew.code}</Text>
            </View>
            <IconButton icon={copied ? 'check' : 'copy'} label={copied ? t('games.lobby.copied') : t('games.lobby.copyCode')} onPress={() => void Clipboard.setStringAsync(crew.code).then(() => setCopied(true))} />
            <IconButton icon="send" label={t('games.group.share')} onPress={() => void Share.share({ message: t('games.group.shareText', { code: crew.code }) }).catch(() => undefined)} />
          </View>
        </View>
      </Card>

      {crew.room ? (
        <Card>
          <View style={{ gap: 10 }}>
            <Text variant="bodyStrong">{t('games.group.inMatch', { game: gameName(crew.room.gameId) })}</Text>
            <Button label={t('games.group.backToMatch')} onPress={() => router.push(ROUTES.gameRoom(crew.room!.id))} />
          </View>
        </Card>
      ) : null}

      <ListGroup title={t('games.group.game')}>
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
        <ListGroup title={t('games.group.options')}>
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

      <Sheet scroll visible={inviting} title={t('games.group.invite')} onClose={() => setInviting(false)}>
        <InvitePanel send={(id) => gamesService.crewInvite(id)} inRoom={new Set(crew.members.map((m) => m.userId))} there={t('games.group.inGroup')} />
      </Sheet>
      <CrewGamePicker visible={picking} crew={crew} games={games} leads={leads} onClose={() => setPicking(false)} onPick={(id) => { setPicking(false); void act(leads ? { type: 'set', game: id } : { type: 'say', wish: mine?.wish === id ? '' : id }); }} />
      <ActionMenu visible={person !== null} title={person ? personName(person.user) : undefined} onClose={() => setPerson(null)} actions={person ? [{ key: 'out', label: t('games.group.takeOut'), icon: 'close', danger: true, onPress: () => void act({ type: 'remove', userId: person.userId }) }] : []} />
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
