import { useState } from 'react';
import { Pressable, Share, View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { displayText, useStyles, useTheme, type Theme } from '@/core/theme';
import { useMyProfile } from '@/features/account/public';
import { ShopEntry } from '../../../shop/ShopEntry';
import { Button, Icon, IconButton, ListGroup, ListRow, Notice, Segmented, Sheet, StatCell, Text, TextField } from '@/shared/components';
import { confirmAction } from '@/shared/utils';

import type { NightfallClient, OverInfo } from '../client/net.ts';
import { useNightfallNet } from '../client/net.ts';
import { useNightfallSettings } from '../client/settingsStore.ts';
import { isMapId, type MapChoice, type Team } from '../engine/map.ts';
import type { BotLevel } from '../engine/protocol.ts';
import { BOT_LEVELS, MAX_TEAM_SIZE, MIN_TEAM_SIZE, NAME_MAX, cleanCode, cleanName } from '../engine/protocol.ts';
import { MapPicker } from './MapPicker.tsx';
import { MenuHero } from './MenuHero.tsx';

/**
 * The NIGHTFALL screens around a match: the main menu (name, team size, quick match, private room, join by code), the room lobby
 * (teams, ready, countdown), the match results, the career numbers and the rules. Every action goes to the game server through
 * `NightfallClient`; nothing here decides anything about a match.
 */
const createStyles = (t: Theme) => ({
  col: { gap: 12 },
  pair: { flexDirection: 'row' as const, gap: 10 },
  block: { gap: t.spacing.sm },
  row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm, alignItems: 'center' as const },
  stepper: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md },
  teams: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.md },
  team: { flexGrow: 1, flexBasis: 240, gap: t.spacing.xs, padding: t.spacing.md, borderRadius: t.radius.lg, backgroundColor: t.colors.surfaceSecondary },
  player: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, minHeight: 36 },
  playerName: { flex: 1 },
  pill: { paddingHorizontal: t.spacing.sm, paddingVertical: 2, borderRadius: t.radius.pill, backgroundColor: t.colors.surface },
  pillOn: { backgroundColor: t.colors.primarySoft },
  stats: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.md },
  stat: { flexBasis: 96, flexGrow: 1 },
  bigTitle: { fontSize: 34, lineHeight: 40, ...displayText(t), letterSpacing: 2 },
  code: { fontSize: 28, lineHeight: 34, ...displayText(t), letterSpacing: 6 },
  card: { padding: t.spacing.lg, borderRadius: t.radius.lg, backgroundColor: t.colors.surfaceSecondary, gap: t.spacing.sm },
});

export type MenuPage = 'home' | 'practice' | 'loadout' | 'settings' | 'layout' | 'career' | 'howto';

// ---------------------------------------------------------------- Main menu

/** The fighter's name (the saved one, or the profile's until one is written) and the field that changes it. */
function useFighterName() {
  const t = useT();
  const settings = useNightfallSettings((s) => s.settings);
  const update = useNightfallSettings((s) => s.update);
  const profile = useMyProfile().data;
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const draft = nameDraft ?? (settings.name || profile?.displayName?.slice(0, NAME_MAX) || '');
  const name = cleanName(draft);
  const keepName = () => {
    if (name && name !== settings.name) update((s) => ({ ...s, name }));
  };
  const field = (
    <TextField
      label={t('nightfall.menu.name')}
      value={draft}
      onChangeText={setNameDraft}
      maxLength={NAME_MAX}
      autoCorrect={false}
      helper={t('nightfall.menu.nameHelper')}
      error={draft.trim().length > 0 && !name ? t('nightfall.errors.name') : null}
      icon="person-outline"
    />
  );
  return { name, keepName, field, saved: settings.name };
}

/** The map asked for with the next match (kept on the phone). */
function useMapChoice() {
  const map = useNightfallSettings((s) => s.settings.gameplay.map);
  const update = useNightfallSettings((s) => s.update);
  const setMap = (m: MapChoice) => update((s) => ({ ...s, gameplay: { ...s.gameplay, map: m } }));
  return { map, setMap };
}

/** What the game server is doing: an error, or the wait for an answer. */
function ConnectionState({ client }: { client: NightfallClient }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const status = useNightfallNet((s) => s.status);
  const error = useNightfallNet((s) => s.error);
  if (status === 'error' && error) return <Notice tone="error" message={t(`nightfall.errors.${error}`)} />;
  if (status !== 'connecting') return null;
  return (
    <View style={styles.card}>
      <Text variant="bodyStrong">{t('nightfall.menu.connecting')}</Text>
      <Text variant="caption" tone="secondary">{t('nightfall.menu.serverNote')}</Text>
      <Button variant="ghost" label={t('nightfall.menu.cancel')} onPress={() => client.close()} />
    </View>
  );
}

export function MenuView({ client, onPage, token }: { client: NightfallClient; onPage: (p: MenuPage) => void; token: string | null }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const settings = useNightfallSettings((s) => s.settings);
  const status = useNightfallNet((s) => s.status);
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const { name, keepName, field, saved } = useFighterName();
  const { map, setMap } = useMapChoice();
  const size = settings.gameplay.teamSize;
  const busy = status === 'connecting';

  const go = (kind: 'quick' | 'create' | 'join') => {
    if (!name) return;
    keepName();
    const intent = kind === 'join' ? { kind, code: cleanCode(code) ?? '' } : { kind, size, map };
    client.connect(settings.serverUrl, name, token, intent);
  };
  const validCode = cleanCode(code) !== null;

  return (
    <View style={styles.col}>
      <MenuHero title={t('nightfall.title')} subtitle={t('nightfall.menu.lead', { size })} />
      {/* Without a name nobody can join: then the field comes first. */}
      {!name && !saved ? field : null}

      <ConnectionState client={client} />
      {busy ? null : (
        <>
          <Button label={t('nightfall.menu.quickMatch')} icon="play" disabled={!name} onPress={() => go('quick')} fullWidth />
          <View style={styles.pair}>
            <Button label={t('nightfall.menu.createRoom')} variant="secondary" height={52} flex disabled={!name} onPress={() => go('create')} />
            <Button label={t('nightfall.menu.joinByCode')} variant="secondary" height={52} flex disabled={!name} onPress={() => setJoining(true)} />
          </View>
          {status === 'error' ? <Button variant="ghost" icon="refresh" label={t('nightfall.errors.retry')} disabled={!name} onPress={() => go('quick')} /> : null}
          <MapPicker any value={map} onChange={setMap} />
        </>
      )}

      <ListGroup>
        <ShopEntry gameId="nightfall" bare />
        <ListRow title={t('nightfall.menu.loadout')} subtitle={t('nightfall.menu.loadoutHint')} icon="target" onPress={() => onPage('loadout')} />
        <ListRow title={t('nightfall.menu.settings')} icon="gear" onPress={() => onPage('settings')} />
        <ListRow title={t('nightfall.menu.howToPlay')} icon="smile" onPress={() => onPage('howto')} />
      </ListGroup>

      <Sheet visible={joining} title={t('nightfall.menu.joinByCode')} onClose={() => setJoining(false)}>
        <View style={styles.block}>
          <TextField
            label={t('nightfall.menu.codeLabel')}
            value={code}
            onChangeText={(v) => setCode(v.toUpperCase())}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={5}
            helper={t('nightfall.menu.codeHelper')}
          />
          <Button label={t('nightfall.menu.join')} disabled={!name || !validCode} onPress={() => { setJoining(false); go('join'); }} fullWidth />
        </View>
      </Sheet>
    </View>
  );
}

/** Name, team size, training and matches against computer players, and my numbers (the gamepad button of the main menu). */
export function PracticeView({ client, onPage, token }: { client: NightfallClient; onPage: (p: MenuPage) => void; token: string | null }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const settings = useNightfallSettings((s) => s.settings);
  const update = useNightfallSettings((s) => s.update);
  const busy = useNightfallNet((s) => s.status) === 'connecting';
  const { name, keepName, field } = useFighterName();
  const { map, setMap } = useMapChoice();
  const size = settings.gameplay.teamSize;
  const level = settings.gameplay.botLevel;
  const solo = (mode: 'bots' | 'training') => {
    if (!name) return;
    keepName();
    client.connect(settings.serverUrl, name, token, { kind: 'solo', mode, level, size, map });
  };
  const setLevel = (l: BotLevel) => update((s) => ({ ...s, gameplay: { ...s.gameplay, botLevel: l } }));
  const levelOptions = BOT_LEVELS.map((l) => ({ value: l, label: t(`nightfall.menu.levels.${l}`) }));
  const setSize = (n: number) => update((s) => ({ ...s, gameplay: { ...s.gameplay, teamSize: Math.max(MIN_TEAM_SIZE, Math.min(MAX_TEAM_SIZE, n)) } }));

  return (
    <View style={styles.col}>
      {field}
      <Text variant="caption" tone="muted">{token ? t('nightfall.menu.signedIn') : t('nightfall.menu.guest')}</Text>
      <ConnectionState client={client} />

      <ListGroup>
        <ListRow
          title={t('nightfall.menu.teamSize')}
          subtitle={t('nightfall.menu.teamSizeValue', { n: size })}
          icon="people"
          trailing={
            <View style={styles.stepper}>
              <IconButton icon="minus" label={t('nightfall.menu.fewer')} onPress={() => setSize(size - 1)} disabled={size <= MIN_TEAM_SIZE} />
              <Text variant="bodyStrong">{formatNumber(size)}</Text>
              <IconButton icon="plus" label={t('nightfall.menu.more')} onPress={() => setSize(size + 1)} disabled={size >= MAX_TEAM_SIZE} />
            </View>
          }
        />
        <ListRow title={t('nightfall.menu.career')} icon="chart" onPress={() => onPage('career')} />
      </ListGroup>

      {busy ? null : <MapPicker any value={map} onChange={setMap} />}
      {busy ? null : (
        <View style={styles.card}>
          <Text variant="bodyStrong">{t('nightfall.menu.soloTitle')}</Text>
          <Button label={t('nightfall.menu.training')} icon="locate-outline" variant="secondary" disabled={!name} onPress={() => solo('training')} fullWidth />
          <Text variant="caption" tone="secondary">{t('nightfall.menu.trainingHint')}</Text>
          <Text variant="caption" tone="secondary">{t('nightfall.menu.botLevel')}</Text>
          <Segmented options={levelOptions} value={level} onChange={setLevel} accessibilityLabel={t('nightfall.menu.botLevel')} />
          <Text variant="caption" tone="muted">{t(`nightfall.menu.levelHints.${level}`)}</Text>
          <Button label={t('nightfall.menu.vsBots')} icon="hardware-chip-outline" disabled={!name} onPress={() => solo('bots')} fullWidth />
          <Text variant="caption" tone="secondary">{t('nightfall.menu.vsBotsHint')}</Text>
        </View>
      )}
      <Text variant="caption" tone="muted">{t('nightfall.menu.serverNote')}</Text>
    </View>
  );
}

// ---------------------------------------------------------------- Lobby

export function LobbyView({ client }: { client: NightfallClient }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const lobby = useNightfallNet((s) => s.lobby);
  const myId = useNightfallNet((s) => s.myId);
  const status = useNightfallNet((s) => s.status);
  if (!lobby) return null;
  const me = lobby.players.find((p) => p.id === myId);
  const running = lobby.phase === 'match' || lobby.phase === 'over';
  const botRoom = lobby.mode === 'bots';
  const level = lobby.level ?? 'medium';
  // The one who opened the room picks the map, until the countdown.
  const picks = lobby.priv && lobby.phase === 'lobby' && lobby.players[0]?.id === myId;
  const list = (team: Team) => {
    const ps = lobby.players.filter((p) => p.team === team);
    const free = Math.max(0, lobby.size - ps.length);
    return (
      <View style={styles.team}>
        <Text variant="bodyStrong" tone={team === 'attackers' ? 'accent' : 'info'}>{t(`nightfall.lobby.${team}`)}</Text>
        {ps.map((p) => (
          <View key={p.id} style={styles.player}>
            <Icon name={p.ready ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={p.ready ? colors.success : colors.textMuted} />
            <Text variant="body" numberOfLines={1} style={styles.playerName}>
              {p.id === myId ? `${p.name} (${t('nightfall.lobby.you')})` : p.name}
            </Text>
            {p.verified ? <Icon name="shield-checkmark" size={16} color={colors.info} /> : null}
            {!p.connected ? <Text variant="caption" tone="danger">{t('nightfall.lobby.offline')}</Text> : null}
            <View style={[styles.pill, p.ready && styles.pillOn]}>
              <Text variant="caption">{p.ready ? t('nightfall.lobby.ready') : t('nightfall.lobby.notReady')}</Text>
            </View>
          </View>
        ))}
        {Array.from({ length: Math.min(free, 10) }, (_, i) => (
          <View key={`free${i}`} style={styles.player}>
            <Icon name="person-add-outline" size={18} color={colors.textMuted} />
            <Text variant="caption" tone="muted">{botRoom ? t('nightfall.lobby.botSlot') : t('nightfall.lobby.empty')}</Text>
          </View>
        ))}
        {me && me.team !== team && !running ? (
          <Button compact variant="ghost" label={team === 'attackers' ? t('nightfall.lobby.switchToAttackers') : t('nightfall.lobby.switchToDefenders')} onPress={() => client.setTeam(team)} />
        ) : null}
      </View>
    );
  };
  const share = () => {
    void Share.share({ message: t('nightfall.lobby.shareCode', { code: lobby.code }) }).catch(() => undefined);
  };
  return (
    <View style={styles.col}>
      <View style={styles.block}>
        <Text variant="caption" tone="secondary">{botRoom ? t('nightfall.lobby.botRoom') : lobby.priv ? t('nightfall.lobby.private') : t('nightfall.lobby.public')}</Text>
        <Pressable onPress={share} accessibilityRole="button" accessibilityLabel={t('nightfall.lobby.shareCode', { code: lobby.code })} style={styles.row}>
          <Text style={styles.code}>{lobby.code}</Text>
          <Icon name="share-outline" size={22} color={colors.primary} />
        </Pressable>
        <Text variant="caption" tone="secondary">{t('nightfall.lobby.shareCode', { code: lobby.code })}</Text>
        <Text variant="caption" tone="secondary">{t('nightfall.lobby.players', { count: lobby.players.length, max: lobby.size * 2 })}</Text>
      </View>
      {status === 'reconnecting' ? <Notice tone="warning" message={t('nightfall.menu.reconnecting')} /> : null}
      {botRoom ? (
        <View style={styles.card}>
          <Text variant="bodyStrong">{t('nightfall.lobby.botLevel')}</Text>
          <Segmented
            options={BOT_LEVELS.map((l) => ({ value: l, label: t(`nightfall.menu.levels.${l}`) }))}
            value={level}
            onChange={(l) => client.setLevel(l)}
            accessibilityLabel={t('nightfall.lobby.botLevel')}
          />
          <Text variant="caption" tone="secondary">{t(`nightfall.menu.levelHints.${level}`)}</Text>
          <Text variant="caption" tone="muted">{t('nightfall.lobby.botFill')}</Text>
        </View>
      ) : null}
      {/* A server from before the maps were added does not say which one it is. */}
      {lobby.map && isMapId(lobby.map) ? <MapPicker value={lobby.map} onChange={picks ? (m) => m !== 'any' && client.setMap(m) : undefined} /> : null}
      {lobby.phase === 'countdown' ? (
        <View style={styles.card}>
          <Text variant="title">{t('nightfall.lobby.countdown', { count: Math.ceil(lobby.countdown) })}</Text>
        </View>
      ) : running ? (
        <Notice tone="info" message={t('nightfall.lobby.matchRunning')} />
      ) : (
        <Text variant="caption" tone="secondary">{botRoom ? t('nightfall.lobby.waitingBots') : t('nightfall.lobby.waiting')}</Text>
      )}
      <View style={styles.teams}>
        {list('attackers')}
        {list('defenders')}
      </View>
      <View style={styles.row}>
        {me && !running ? (
          <Button icon={me.ready ? 'close-circle-outline' : 'checkmark-circle-outline'} label={me.ready ? t('nightfall.lobby.unsetReady') : t('nightfall.lobby.setReady')} variant={me.ready ? 'secondary' : 'primary'} onPress={() => client.setReady(!me.ready)} />
        ) : null}
        <Button icon="exit-outline" variant="ghost" label={t('nightfall.lobby.leave')} onPress={() => client.leave()} />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- Results

export function ResultsView({ client, over, onBack }: { client: NightfallClient; over: OverInfo; onBack: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const ms = client.matchStats;
  const outcome = over.win === null ? 'draw' : over.win === over.myTeam ? 'victory' : 'defeat';
  const mvpName = over.mvp > 0 ? client.nameOf(over.mvp) : null;
  const cells: { k: keyof typeof ms; label: string }[] = [
    { k: 'kills', label: t('nightfall.results.kills') },
    { k: 'deaths', label: t('nightfall.results.deaths') },
    { k: 'assists', label: t('nightfall.results.assists') },
    { k: 'headshots', label: t('nightfall.results.headshots') },
    { k: 'damage', label: t('nightfall.results.damage') },
    { k: 'plants', label: t('nightfall.results.plants') },
    { k: 'defuses', label: t('nightfall.results.defuses') },
  ];
  return (
    <View style={styles.col}>
      <Text style={styles.bigTitle} tone={outcome === 'victory' ? 'success' : outcome === 'defeat' ? 'danger' : 'primary'}>
        {t(`nightfall.results.${outcome}`)}
      </Text>
      <Text variant="title">{t('nightfall.results.final', { a: over.sa, d: over.sd })}</Text>
      {mvpName ? <Text variant="bodyStrong" tone="accent">{t('nightfall.results.mvp', { name: mvpName })}</Text> : null}
      <Text variant="bodyStrong">{t('nightfall.results.yourMatch')}</Text>
      <View style={styles.stats}>
        {cells.map((c) => (
          <View key={c.k} style={styles.stat}>
            <StatCell value={formatNumber(ms[c.k])} label={c.label} />
          </View>
        ))}
      </View>
      <View style={styles.row}>
        <Button label={t('nightfall.results.backToRoom')} icon="people-outline" onPress={onBack} />
        <Button label={t('nightfall.results.leave')} icon="exit-outline" variant="ghost" onPress={() => client.leave()} />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- Career

export function CareerView() {
  const t = useT();
  const styles = useStyles(createStyles);
  const stats = useNightfallSettings((s) => s.stats);
  const resetStats = useNightfallSettings((s) => s.resetStats);
  const kd = stats.deaths > 0 ? stats.kills / stats.deaths : stats.kills;
  const cells: [string, string][] = [
    [t('nightfall.career.matches'), formatNumber(stats.matches)],
    [t('nightfall.career.wins'), formatNumber(stats.wins)],
    [t('nightfall.career.losses'), formatNumber(stats.losses)],
    [t('nightfall.career.draws'), formatNumber(stats.draws)],
    [t('nightfall.career.kills'), formatNumber(stats.kills)],
    [t('nightfall.career.deaths'), formatNumber(stats.deaths)],
    [t('nightfall.career.kd'), formatNumber(kd, { maximumFractionDigits: 2, minimumFractionDigits: 2 })],
    [t('nightfall.career.headshots'), formatNumber(stats.headshots)],
    [t('nightfall.career.damage'), formatNumber(stats.damage)],
    [t('nightfall.career.plants'), formatNumber(stats.plants)],
    [t('nightfall.career.defuses'), formatNumber(stats.defuses)],
    [t('nightfall.career.mvps'), formatNumber(stats.mvps)],
  ];
  return (
    <View style={styles.col}>
      {stats.matches === 0 ? <Notice tone="info" message={t('nightfall.career.empty')} /> : null}
      <View style={styles.stats}>
        {cells.map(([label, value]) => (
          <View key={label} style={styles.stat}>
            <StatCell value={value} label={label} />
          </View>
        ))}
      </View>
      <Button
        variant="ghost"
        icon="trash-outline"
        label={t('nightfall.career.reset')}
        disabled={stats.matches === 0}
        onPress={() =>
          confirmAction({
            title: t('nightfall.career.resetTitle'),
            message: t('nightfall.career.empty'),
            confirmLabel: t('nightfall.career.resetConfirm'),
            cancelLabel: t('nightfall.menu.cancel'),
            destructive: true,
            onConfirm: resetStats,
          })
        }
      />
    </View>
  );
}

// ---------------------------------------------------------------- How to play

export function HowToView() {
  const t = useT();
  const styles = useStyles(createStyles);
  const parts = [
    ['goalTitle', 'goal'],
    ['moneyTitle', 'money'],
    ['bombTitle', 'bomb'],
    ['controlsTitle', 'controls'],
    ['keysTitle', 'keys'],
    ['soloTitle', 'solo'],
    ['fairTitle', 'fair'],
  ] as const;
  return (
    <View style={styles.col}>
      {parts.map(([h, b]) => (
        <View key={h} style={styles.block}>
          <Text variant="bodyStrong">{t(`nightfall.howto.${h}`)}</Text>
          <Text variant="body" tone="secondary">{t(`nightfall.howto.${b}`)}</Text>
        </View>
      ))}
    </View>
  );
}
