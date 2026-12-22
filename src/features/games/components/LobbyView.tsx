import * as Clipboard from 'expo-clipboard';
import { useEffect, useState, type ComponentProps, type ComponentType } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { ActionMenu, Avatar, Button, Card, Icon, LookArt, Notice, Sheet, Text } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { GAME_MANIFESTS, sanitizeSettings } from '../engine/catalog';
import { lobbyState } from '../engine/lifecycle';
import type { Participant, RoomSnapshot } from '../engine/types';
import { autoStartTexts, gameName, gameTexts, personName, settingLabel, settingValueLabel } from '../labels';
import { useCountdown } from '../hooks/useGameRoom';
import { gamesService } from '../services';

import { InvitePanel } from './InvitePanel';
import { ShareToChatPanel } from './ShareToChatPanel';
import { ConnectionBadge } from './ConnectionBadge';
import { PlayerList } from './PlayerList';
import { SettingsForm } from './SettingsForm';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  header: { backgroundColor: t.colors.lobby, overflow: 'hidden' as const, paddingHorizontal: 12, paddingBottom: 22, gap: 14 },
  topRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  topTitle: { flex: 1 },
  live: { borderRadius: t.radius.pill, backgroundColor: t.colors.background },
  titleBlock: { paddingHorizontal: 8, gap: 6 },
  codeBox: { marginHorizontal: 8, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: t.radius.button, backgroundColor: t.colors.lobbyWell },
  codeText: { flex: 1, gap: 2 },
  copyBtn: { height: 36, paddingHorizontal: 14, borderRadius: t.radius.buttonSmall, backgroundColor: t.colors.onLobby, alignItems: 'center' as const, justifyContent: 'center' as const },
  iconHit: { width: 44, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const },
  body: { padding: t.layout.screenPadding, gap: 14, paddingBottom: t.spacing.xxl },
  playersHead: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const },
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 10 },
  seatWrap: { width: '48%' as const, flexGrow: 1 },
  seat: { minHeight: 64, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, paddingVertical: 10, paddingHorizontal: 12 },
  seatBody: { flex: 1, minWidth: 0 },
  empty: { width: '48%' as const, flexGrow: 1, height: 64, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, paddingHorizontal: 12, borderRadius: t.radius.xl, borderWidth: 1.5, borderStyle: 'dashed' as const, borderColor: t.colors.borderStrong },
  well: { padding: 14, gap: 4, borderRadius: t.radius.xl, backgroundColor: t.colors.surfaceSecondary },
  inner: { gap: t.spacing.md },
  bar: { flexDirection: 'row' as const, gap: 10, paddingTop: 12, paddingHorizontal: t.layout.screenPadding, borderTopWidth: 1, borderTopColor: t.colors.border, backgroundColor: t.colors.background },
});

type Run = <T>(call: () => Promise<{ ok: true; value: T } | { ok: false; error: { code: string; message: string } }>) => Promise<T | undefined>;

type GamePart<P> = ComponentType<P> | undefined;

/**
 * Waiting room: code, people, ready state, host controls (start, kick, hand over, settings), invitations, and the game's own part
 * (racing: car and paint). A quick-match room of a race game counts down to its own start (server: game_rooms.auto_start_at).
 */
export function LobbyView({ snapshot, me, run, busy, onLeave, offset = 0, Extra, PlayerTag, error, connection }: {
  snapshot: RoomSnapshot;
  me: string | null;
  run: Run;
  busy: boolean;
  onLeave: () => void;
  /** Device clock minus server clock (ms), for the quick-match countdown. */
  offset?: number;
  Extra?: GamePart<{ snapshot: RoomSnapshot; me: string | null }>;
  PlayerTag?: GamePart<{ snapshot: RoomSnapshot; userId: string }>;
  /** Last command error, shown above the seats. */
  error?: string | null;
  connection?: ComponentProps<typeof ConnectionBadge>['status'];
}) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [seatMenu, setSeatMenu] = useState<Participant | null>(null);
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

  const readyCount = players.filter((p) => p.isReady || p.userId === room.hostId).length;
  const emptySeats = Math.max(0, Math.min(room.maxPlayers - players.length, 6));
  const texts = gameTexts(room.gameId);
  const seatState = (p: Participant): { label: string; ok: boolean } => {
    if (!p.online) return { label: t('games.lobby.offline'), ok: false };
    if (p.userId === room.hostId) return { label: `${t('games.lobby.host')} · ${t('games.lobby.ready').toLowerCase()}`, ok: true };
    return p.isReady ? { label: t('games.lobby.ready'), ok: true } : { label: t('games.lobby.notReady'), ok: false };
  };
  const seatName = (p: Participant) => (p.userId === me ? `${personName(p.user)} (${t('games.lobby.you').toLowerCase()})` : personName(p.user));

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <LookArt quiet />
        <View style={styles.topRow}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('games.lobby.leave')} onPress={onLeave} style={styles.iconHit}>
            <Icon name="chevron-left" size={22} color={colors.onLobby} />
          </Pressable>
          <Text variant="subheading" style={[styles.topTitle, { color: colors.onLobby, fontSize: 15, lineHeight: 20 }]} numberOfLines={1}>{texts.name}</Text>
          {connection ? <View style={styles.live}><ConnectionBadge status={connection} /></View> : null}
          {lobby.isHost ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('games.lobby.settings')} onPress={() => { setSaved(false); setEditing((v) => !v); }} style={styles.iconHit}>
              <Icon name="sliders" size={22} color={colors.onLobby} />
            </Pressable>
          ) : null}
        </View>
        <View style={styles.titleBlock}>
          <Text variant="display" style={{ color: colors.onLobby, fontSize: 30, lineHeight: 36, letterSpacing: -0.6 }} numberOfLines={2}>{room.name}</Text>
          {summary ? <Text variant="caption" style={{ color: colors.onLobbyDim, fontSize: 14, lineHeight: 20 }}>{summary}</Text> : null}
        </View>
        {room.code ? (
          <View style={styles.codeBox}>
            <View style={styles.codeText}>
              <Text variant="overline" style={{ color: colors.onLobbyDim }}>{t('games.lobby.code')}</Text>
              <Text variant="heading" selectable style={{ color: colors.onLobby, letterSpacing: 2, fontVariant: ['tabular-nums'] }}>{room.code}</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => void copy()} style={styles.copyBtn}>
              <Text variant="captionStrong" style={{ color: colors.lobby }}>{copied ? t('games.lobby.copied') : t('games.lobby.copyCode')}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {error ? <Notice tone="error" message={error} /> : null}
        <View style={styles.playersHead}>
          <Text variant="subheading">{t('games.lobby.playersTitle')}</Text>
          <Text variant="caption" tone="secondary">{t('games.lobby.playersMeta', { count: players.length, max: room.maxPlayers, ready: readyCount })}</Text>
        </View>
        <View style={styles.grid}>
          {players.map((p) => {
            const st = seatState(p);
            const canManage = lobby.isHost && p.userId !== me;
            return (
              <Pressable key={p.userId} accessibilityRole={canManage ? 'button' : undefined} accessibilityLabel={canManage ? t('games.lobby.seatActions') : undefined} disabled={!canManage} onPress={() => setSeatMenu(p)} style={styles.seatWrap}>
                <Card padded={false}>
                  <View style={styles.seat}>
                  <Avatar name={personName(p.user)} uri={p.user?.avatarUrl ?? null} size={40} />
                  <View style={styles.seatBody}>
                    <Text variant="bodyStrong" numberOfLines={1} style={{ fontSize: 15 }}>{seatName(p)}</Text>
                    <Text variant="caption" style={{ color: st.ok ? colors.success : colors.textMuted, fontSize: 12, lineHeight: 16 }} numberOfLines={1}>{st.label}</Text>
                    {PlayerTag ? <PlayerTag snapshot={snapshot} userId={p.userId} /> : null}
                  </View>
                  </View>
                </Card>
              </Pressable>
            );
          })}
          {Array.from({ length: emptySeats }, (_, i) => (
            <Pressable key={`e${i}`} accessibilityRole="button" onPress={() => setShowInvite(true)} style={styles.empty}>
              <Icon name="plus" size={20} tone="secondary" />
              <Text variant="bodyStrong" tone="secondary" style={{ fontSize: 15 }}>{t('games.lobby.inviteShort')}</Text>
            </Pressable>
          ))}
        </View>
        <Text variant="caption" tone="secondary">{waiting}</Text>

        {spectators.length > 0 ? (
          <>
            <Text variant="captionStrong" tone="secondary">{t('games.lobby.spectators')}</Text>
            <PlayerList people={spectators} hostId={room.hostId} me={me} canKick={lobby.isHost} onKick={kick} />
          </>
        ) : null}

        {Extra ? <Extra snapshot={snapshot} me={me} /> : null}

        {saved ? <Notice tone="success" message={t('games.lobby.settingsSaved')} /> : null}
        {editing ? (
          <Card>
            <View style={styles.inner}>
              <Text variant="subheading">{t('games.lobby.settings')}</Text>
              <SettingsForm gameId={room.gameId} value={draft} onChange={setDraft} />
              <Button label={t('games.lobby.saveSettings')} loading={busy} onPress={() => void save()} />
            </View>
          </Card>
        ) : null}

        {texts.description ? (
          <View style={styles.well}>
            <Text variant="bodyStrong" style={{ fontSize: 15 }}>{t('games.lobby.howTo')}</Text>
            <Text variant="caption" tone="secondary">{texts.description}</Text>
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) + 10 }]}>
        <View style={{ flex: 1 }}>
          <Button label={t('games.lobby.shareToChat')} variant="secondary" fullWidth onPress={() => setShowShare(true)} />
        </View>
        {myRole === 'player' && !lobby.isHost ? (
          <View style={{ flex: 1.3 }}>
            <Button
              label={snapshot.me?.isReady ? t('games.lobby.setNotReady') : t('games.lobby.setReady')}
              variant={snapshot.me?.isReady ? 'ghost' : 'primary'}
              fullWidth
              loading={busy}
              onPress={() => void run(() => gamesService.setReady(room.id, !snapshot.me?.isReady))}
            />
          </View>
        ) : null}
        {lobby.isHost ? (
          <View style={{ flex: 1.3 }}>
            <Button label={t('games.lobby.start')} fullWidth loading={busy} disabled={!lobby.canStart} onPress={() => void run(() => gamesService.start(room.id))} />
          </View>
        ) : null}
      </View>

      <Sheet visible={showInvite} title={t('games.lobby.invite')} onClose={() => setShowInvite(false)}>
        <InvitePanel roomId={room.id} inRoom={new Set(snapshot.participants.map((p) => p.userId))} />
      </Sheet>
      <Sheet visible={showShare} title={t('games.lobby.shareToChat')} onClose={() => setShowShare(false)}>
        <ShareToChatPanel roomId={room.id} />
      </Sheet>
      <ActionMenu
        visible={seatMenu !== null}
        title={seatMenu ? personName(seatMenu.user) : undefined}
        onClose={() => setSeatMenu(null)}
        actions={seatMenu ? [
          ...(seatMenu.role === 'player' ? [{ key: 'host', label: t('games.lobby.makeHost'), icon: 'star' as const, onPress: () => makeHost(seatMenu) }] : []),
          { key: 'kick', label: t('games.lobby.kick'), icon: 'close' as const, danger: true, onPress: () => kick(seatMenu) },
        ] : []}
      />
    </View>
  );
}
