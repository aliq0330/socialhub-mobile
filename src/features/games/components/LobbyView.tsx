import * as Clipboard from 'expo-clipboard';
import { useEffect, useState, type ComponentType } from 'react';
import { Share, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Card, Notice, Text } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { GAME_MANIFESTS, sanitizeSettings } from '../engine/catalog';
import { lobbyState } from '../engine/lifecycle';
import type { Participant, RoomSnapshot } from '../engine/types';
import { autoStartTexts, gameName, personName, settingLabel, settingValueLabel } from '../labels';
import { useCountdown } from '../hooks/useGameRoom';
import { gamesService } from '../services';

import { InvitePanel } from './InvitePanel';
import { ShareToChatPanel } from './ShareToChatPanel';
import { PlayerList } from './PlayerList';
import { SettingsForm } from './SettingsForm';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.lg },
  codeRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const },
  code: { letterSpacing: 4, flex: 1, minWidth: 140 },
  inner: { gap: t.spacing.md },
  row: { flexDirection: 'row' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const },
});

type Run = <T>(call: () => Promise<{ ok: true; value: T } | { ok: false; error: { code: string; message: string } }>) => Promise<T | undefined>;

type GamePart<P> = ComponentType<P> | undefined;

/**
 * Waiting room: code, people, ready state, host controls (start, kick, hand over, settings), invitations, and the game's own part
 * (racing: car and paint). A quick-match room of a race game counts down to its own start (server: game_rooms.auto_start_at).
 */
export function LobbyView({ snapshot, me, run, busy, onLeave, offset = 0, Extra, PlayerTag }: {
  snapshot: RoomSnapshot;
  me: string | null;
  run: Run;
  busy: boolean;
  onLeave: () => void;
  /** Device clock minus server clock (ms), for the quick-match countdown. */
  offset?: number;
  Extra?: GamePart<{ snapshot: RoomSnapshot; me: string | null }>;
  PlayerTag?: GamePart<{ snapshot: RoomSnapshot; userId: string }>;
}) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { room } = snapshot;
  const lobby = lobbyState(snapshot, me);
  const [copied, setCopied] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, string | number>>(() => sanitizeSettings(room.gameId, room.settings));
  const [saved, setSaved] = useState(false);
  const players = snapshot.participants.filter((p) => p.role === 'player');
  const spectators = snapshot.participants.filter((p) => p.role === 'spectator');
  const myRole = snapshot.me?.role;

  useEffect(() => {
    if (!editing) setDraft(sanitizeSettings(room.gameId, room.settings));
  }, [room.gameId, room.settings, editing]);

  const copy = async () => {
    if (!room.code) return;
    await Clipboard.setStringAsync(room.code);
    setCopied(true);
  };
  const share = () => {
    if (room.code) void Share.share({ message: t('games.lobby.shareText', { game: gameName(room.gameId), code: room.code }) });
  };
  const kick = (p: Participant) =>
    confirmAction({
      title: t('games.lobby.kick'),
      message: t('games.lobby.kickConfirm', { name: personName(p.user) }),
      confirmLabel: t('games.lobby.kick'),
      cancelLabel: t('common.shared.cancel'),
      destructive: true,
      onConfirm: () => void run(() => gamesService.kick(room.id, p.userId)),
    });
  const makeHost = (p: Participant) =>
    confirmAction({
      title: t('games.lobby.makeHost'),
      message: t('games.lobby.makeHostConfirm', { name: personName(p.user) }),
      confirmLabel: t('games.lobby.makeHost'),
      cancelLabel: t('common.shared.cancel'),
      onConfirm: () => void run(() => gamesService.transferHost(room.id, p.userId)),
    });
  const save = async () => {
    const r = await run(() => gamesService.updateRoom(room.id, { settings: sanitizeSettings(room.gameId, draft) }));
    if (r) {
      setEditing(false);
      setSaved(true);
    }
  };

  // A race room starts by itself (3-2-1) when its last seat is taken: say how many riders / drivers are still missing.
  const autoStart = GAME_MANIFESTS.find((m) => m.id === room.gameId)?.autoStart === true;
  const seatsLeft = Math.max(0, room.maxPlayers - players.length);
  // Quick match: the room starts by itself when its timer runs out (with at least 2), whether or not it is full.
  const quickLeft = useCountdown(autoStart && players.length >= 2 ? snapshot.lobby.autoStartAt : null, offset, 500);
  const waiting = autoStart && quickLeft !== null
    ? autoStartTexts(room.gameId).quick(Math.ceil(quickLeft / 1000))
    : autoStart
    ? autoStartTexts(room.gameId).lobby(seatsLeft)
    : lobby.missingPlayers > 0
    ? t('games.lobby.waitingForPlayers', { count: lobby.missingPlayers })
    : lobby.notReady.length > 0
      ? t('games.lobby.waitingForReady', { count: lobby.notReady.length })
      : lobby.isHost
        ? t('games.lobby.readyToStart')
        : t('games.lobby.waitingForHost');

  const summary = Object.entries(sanitizeSettings(room.gameId, room.settings))
    .map(([k, v]) => `${settingLabel(k)}: ${settingValueLabel(k, v)}`)
    .join(' · ');

  return (
    <View style={styles.gap}>
      {room.code ? (
        <Card>
          <View style={styles.inner}>
            <Text variant="captionStrong" tone="secondary">{t('games.lobby.code')}</Text>
            <View style={styles.codeRow}>
              <Text variant="title" style={styles.code} selectable>{room.code}</Text>
              <Button label={copied ? t('games.lobby.copied') : t('games.lobby.copyCode')} icon="copy-outline" compact variant="secondary" onPress={() => void copy()} />
              <Button label={t('games.lobby.shareCode')} icon="share-outline" compact variant="secondary" onPress={share} />
            </View>
          </View>
        </Card>
      ) : null}

      <Card>
        <View style={styles.inner}>
          <Text variant="subheading">{t('games.lobby.players', { count: players.length, max: room.maxPlayers })}</Text>
          <PlayerList people={players} hostId={room.hostId} me={me} canKick={lobby.isHost} onKick={kick} onMakeHost={makeHost} Tag={PlayerTag} snapshot={snapshot} />
          {spectators.length > 0 ? (
            <>
              <Text variant="captionStrong" tone="secondary">{t('games.lobby.spectators')}</Text>
              <PlayerList people={spectators} hostId={room.hostId} me={me} canKick={lobby.isHost} onKick={kick} />
            </>
          ) : null}
          <Text variant="body" tone="secondary">{waiting}</Text>
        </View>
      </Card>

      {Extra ? <Extra snapshot={snapshot} me={me} /> : null}

      {saved ? <Notice tone="success" message={t('games.lobby.settingsSaved')} /> : null}

      {myRole === 'player' && !lobby.isHost ? (
        <Button
          label={snapshot.me?.isReady ? t('games.lobby.setNotReady') : t('games.lobby.setReady')}
          variant={snapshot.me?.isReady ? 'secondary' : 'primary'}
          icon={snapshot.me?.isReady ? 'close-circle-outline' : 'checkmark-circle-outline'}
          loading={busy}
          onPress={() => void run(() => gamesService.setReady(room.id, !snapshot.me?.isReady))}
        />
      ) : null}
      {lobby.isHost ? <Button label={t('games.lobby.start')} icon="play" loading={busy} disabled={!lobby.canStart} onPress={() => void run(() => gamesService.start(room.id))} /> : null}

      <Card>
        <View style={styles.inner}>
          <Text variant="subheading">{t('games.lobby.settings')}</Text>
          {editing ? (
            <>
              <SettingsForm gameId={room.gameId} value={draft} onChange={setDraft} />
              <Button label={t('games.lobby.saveSettings')} loading={busy} onPress={() => void save()} />
            </>
          ) : (
            <>
              <Text variant="body" tone="secondary">{summary}</Text>
              {lobby.isHost ? <Button label={t('games.lobby.settings')} icon="options-outline" variant="secondary" compact onPress={() => { setSaved(false); setEditing(true); }} /> : null}
            </>
          )}
        </View>
      </Card>

      <View style={styles.row}>
        <Button label={t('games.lobby.invite')} icon="person-add-outline" variant="secondary" onPress={() => setShowInvite((v) => !v)} />
        <Button label={t('games.lobby.shareToChat')} icon="chatbubbles-outline" variant="secondary" onPress={() => setShowShare((v) => !v)} />
        <Button label={t('games.lobby.leave')} icon="exit-outline" variant="ghost" onPress={onLeave} />
      </View>
      {showInvite ? <InvitePanel roomId={room.id} inRoom={new Set(snapshot.participants.map((p) => p.userId))} /> : null}
      {showShare ? <ShareToChatPanel roomId={room.id} /> : null}
    </View>
  );
}
