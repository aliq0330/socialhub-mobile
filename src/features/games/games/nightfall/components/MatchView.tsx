import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { AppState, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { ActionList, Button, Icon, Text, type IconName } from '@/shared/components';
import { confirmAction } from '@/shared/utils';

import { useNightfallHud } from '../client/hud.ts';
import { newInput, press } from '../client/input.ts';
import type { NightfallClient } from '../client/net.ts';
import { useNightfallNet } from '../client/net.ts';
import type { TOP_BUTTONS } from '../client/layout.ts';
import type { GraphicsSettings } from '../client/settingsModel.ts';
import { useNightfallSettings } from '../client/settingsStore.ts';
import { useGyroAim } from '../client/useGyroAim.ts';
import { releasePointer, useKeyboardMouse } from '../client/useKeyboardMouse.ts';
import { BTN } from '../engine/movement.ts';
import type { BuyItem } from '../engine/weapons.ts';
import { canTeamBuy } from '../engine/weapons.ts';
import { useLandscape } from '../client/orientation.ts';
import { BuyMenu } from './BuyMenu.tsx';
import { HudEditor } from './HudEditor.tsx';
import { NightfallHud } from './NightfallHud.tsx';
import { NightfallStage, type NightfallStageHandle } from './NightfallStage.tsx';
import { MatchSheet } from './MatchSheet.tsx';
import { Scoreboard } from './Scoreboard.tsx';
import { SettingsPanel } from './SettingsPanel.tsx';
import { TouchControls } from './TouchControls.tsx';
import { useHudPlaces } from './useHudPlaces.ts';

/**
 * A running NIGHTFALL match: the 3D stage, the HUD, touch controls (phones and touch screens), keyboard and mouse (browsers),
 * gyroscope aim, the buy menu, the scoreboard and the pause menu. Landscape on phones. Menus stop the input (the player stands
 * still) but never the match: it goes on on the server.
 */
const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  round: { flex: 1, borderRadius: 999, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.overlay, borderWidth: 1, borderColor: t.colors.border },
  roundOn: { borderColor: t.colors.primary },
  scrim: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, backgroundColor: t.colors.overlay, alignItems: 'center' as const, justifyContent: 'center' as const, padding: t.spacing.lg },
  card: { width: '100%' as const, alignSelf: 'center' as const, maxWidth: 760, maxHeight: '92%' as const, borderRadius: t.radius.lg, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border, padding: t.spacing.lg, gap: t.spacing.md },
  cardHead: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: t.spacing.md },
  hint: { position: 'absolute' as const, alignSelf: 'center' as const, paddingHorizontal: t.spacing.md, paddingVertical: t.spacing.sm, borderRadius: t.radius.pill, backgroundColor: t.colors.overlay },
  spectate: { position: 'absolute' as const, alignSelf: 'center' as const },
});

/** Touch controls on phones, and in a browser when the main pointer is a finger. */
function touchFirst(): boolean {
  if (Platform.OS !== 'web') return true;
  const mm = (globalThis as { matchMedia?: (q: string) => { matches: boolean } }).matchMedia;
  return !!mm?.('(pointer: coarse)').matches;
}

/** `leave`: in a game room the platform asks and lets go. */
export function MatchView({ client, onLeft, leave: away }: { client: NightfallClient; onLeft: () => void; leave?: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const settings = useNightfallSettings((s) => s.settings);
  const update = useNightfallSettings((s) => s.update);
  const loadouts = useNightfallSettings((s) => s.loadouts);
  const status = useNightfallNet((s) => s.status);
  const alive = useNightfallHud((s) => s.frame.alive);
  const canBuy = useNightfallHud((s) => s.frame.canBuy);
  const training = useNightfallNet((s) => s.match?.mode === 'training');
  const canUse = useNightfallHud((s) => s.frame.canUse);
  const myTeam = useNightfallHud((s) => s.frame.myTeam);
  // Only the switch-over: this view holds the whole match and must not follow a number that changes with every frame.
  const aimOn = useNightfallHud((s) => s.frame.aim > 0.5 || s.frame.scoped);
  const spectating = useNightfallHud((s) => s.frame.spectating);
  const phase = useNightfallHud((s) => s.frame.phase);
  const round = useNightfallHud((s) => s.frame.round);
  const matchInfo = useNightfallNet((s) => s.match);

  const orientReady = useLandscape();
  const input = useRef(newInput());
  const paused = useRef(false);
  const stage = useRef<NightfallStageHandle>(null);
  const root = useRef<ComponentRef<typeof View>>(null);
  const [touch] = useState(touchFirst);
  const [menu, setMenu] = useState(false);
  const [buy, setBuy] = useState(false);
  const [board, setBoard] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [crouch, setCrouch] = useState(false);
  const [gfxError, setGfxError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);

  // Any menu over the match stops the input.
  const covered = menu || buy || settingsOpen || editing;
  useEffect(() => {
    paused.current = covered;
    if (covered) {
      const i = input.current;
      i.held = 0;
      i.tapped = 0;
      i.moveX = 0;
      i.moveY = 0;
      i.aimToggle = false;
      setCrouch(false);
      releasePointer();
    }
  }, [covered]);

  // Leaving the app: nothing stays pressed (the match goes on on the server; the seat is kept for 90 s).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') {
        Object.assign(input.current, { held: 0, tapped: 0, moveX: 0, moveY: 0 });
        setCrouch(false);
      }
    });
    return () => sub.remove();
  }, []);

  // Pointer-lock state for the "click to aim" hint in browsers.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return undefined;
    const on = () => setLocked(document.pointerLockElement !== null);
    document.addEventListener('pointerlockchange', on);
    return () => document.removeEventListener('pointerlockchange', on);
  }, []);

  const zoom = () => {
    const f = useNightfallHud.getState().frame;
    return f.scoped ? 0.3 : 1 - 0.18 * f.aim;
  };
  const lookSens = () => {
    const f = useNightfallHud.getState().frame;
    const c = useNightfallSettings.getState().settings.controls;
    return c.lookSensitivity * (f.aim > 0.5 ? c.adsSensitivity : 1);
  };
  const aiming = useCallback(() => useNightfallHud.getState().frame.aim > 0.5, []);

  const leave = away ?? (() =>
    confirmAction({
      title: t('nightfall.pause.leaveTitle'),
      message: t('nightfall.pause.leaveMessage'),
      confirmLabel: t('nightfall.pause.leaveConfirm'),
      cancelLabel: t('nightfall.menu.cancel'),
      destructive: true,
      onConfirm: () => {
        setMenu(false);
        client.leave();
        onLeft();
      },
    }));
  const openBuy = () => {
    if (useNightfallHud.getState().frame.canBuy) setBuy(true);
  };
  const quickBuy = () => {
    const team = useNightfallHud.getState().frame.myTeam;
    if (!team) return;
    // The server checks every item (money, zone, time, team); what cannot be bought is simply refused.
    for (const item of loadouts[team]) if (canTeamBuy(team, item)) client.buy(item);
  };

  useKeyboardMouse(input, {
    target: root,
    enabled: !touch && !covered,
    sensitivity: () => 0.0022 * lookSens() * zoom(),
    invertY: settings.controls.invertY,
    holdToAim: settings.controls.holdToAim,
    onBuy: () => (buy ? setBuy(false) : openBuy()),
    onScoreboard: setBoard,
    onPause: () => setMenu(true),
    onDrop: () => client.drop(),
  });
  useGyroAim(input, settings.controls.gyro, !covered && Platform.OS !== 'web', aiming);

  const toggleCrouch = () => {
    setCrouch((c) => {
      press(input.current, BTN.CROUCH, !c);
      return !c;
    });
  };
  const onQualityDrop = useCallback((g: GraphicsSettings) => update((s) => ({ ...s, graphics: g })), [update]);
  const onError = useCallback((m: string) => setGfxError(m), []);

  const top = insets.top + 6;
  const places = useHudPlaces();
  const topButton = (id: (typeof TOP_BUTTONS)[number], icon: IconName, label: string, onPress: () => void, on = false) => {
    const p = places[id];
    if (p.hidden) return null;
    return (
      <View style={{ position: 'absolute', left: p.x - p.w / 2, top: p.y - p.h / 2, width: p.w, height: p.h, opacity: p.opacity }}>
        <Pressable style={[styles.round, on && styles.roundOn]} hitSlop={4} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
          <Icon name={icon} size={Math.round(p.w / 2)} color={colors.onHud} />
        </Pressable>
      </View>
    );
  };

  return (
    <GestureHandlerRootView style={styles.root}>
      <View ref={root} style={StyleSheet.absoluteFill} collapsable={false}>
        {orientReady ? (
          <NightfallStage ref={stage} client={client} settings={settings} input={input} paused={paused} onError={onError} onQualityDrop={onQualityDrop} />
        ) : null}
        {editing ? null : <NightfallHud
          fovDeg={settings.gameplay.fov}
          crosshairColor={settings.gameplay.crosshairColor}
          crosshairSize={settings.gameplay.crosshairSize}
          showFps={settings.graphics.showFps}
          places={places}
        />}
      </View>
      {touch && alive && !covered ? (
        <TouchControls
          input={input}
          look={() => ({ fov: settings.gameplay.fov * zoom(), sensitivity: lookSens(), invertY: settings.controls.invertY })}
          places={places}
          holdToAim={settings.controls.holdToAim}
          aimOn={aimOn}
          canUse={canUse}
          crouchOn={crouch}
          onToggleCrouch={toggleCrouch}
        />
      ) : null}

      {editing ? null : (
        <>
          {canBuy ? topButton('quickBuy', 'flash', t('nightfall.loadout.quickBuy'), quickBuy) : null}
          {canBuy ? topButton('buy', 'cart-outline', t('nightfall.controls.buy'), openBuy, buy) : null}
          {topButton('board', 'list', t('nightfall.controls.scoreboard'), () => setBoard((b) => !b), board)}
          {topButton('pause', 'pause', t('nightfall.controls.menu'), () => setMenu(true))}
        </>
      )}

      {!alive && spectating !== null && phase !== 'buy' ? (
        <View style={[styles.spectate, { bottom: insets.bottom + 70 }]}>
          <Button compact variant="secondary" icon="eye-outline" label={t('nightfall.hud.nextPlayer')} onPress={() => stage.current?.nextSpectate()} />
        </View>
      ) : null}
      {!touch && !locked && !covered && !board ? (
        <View style={[styles.hint, { bottom: insets.bottom + 64 }]} pointerEvents="none">
          <Text variant="caption" style={{ color: colors.onHud }}>{t('nightfall.hud.clickToAim')}</Text>
        </View>
      ) : null}

      {board ? (
        <Pressable style={styles.scrim} onPress={() => setBoard(false)} accessibilityRole="button" accessibilityLabel={t('nightfall.scoreboard.title')}>
          <View style={styles.card}>
            <Text variant="heading">{t('nightfall.scoreboard.title')}</Text>
            {matchInfo ? <Text variant="caption" tone="secondary">{t('nightfall.scoreboard.round', { n: round, max: matchInfo.maxRounds, win: matchInfo.winRounds })}</Text> : null}
            <ScrollView>
              <Scoreboard />
            </ScrollView>
          </View>
        </Pressable>
      ) : null}

      {gfxError ? (
        <View style={styles.scrim}>
          <View style={styles.card}>
            <Text variant="bodyStrong" tone="danger">{t('nightfall.errors.graphics', { message: gfxError })}</Text>
            <Button label={t('nightfall.pause.leave')} icon="exit-outline" onPress={() => {
              client.leave();
              onLeft();
            }} />
          </View>
        </View>
      ) : null}

      {status === 'reconnecting' ? (
        <View style={[styles.hint, { top: top + 48 }]} pointerEvents="none">
          <Text variant="caption" style={{ color: colors.onHud }}>{t('nightfall.menu.reconnecting')}</Text>
        </View>
      ) : null}

      <BuyMenu visible={buy} onClose={() => setBuy(false)} onBuy={(item: BuyItem) => client.buy(item)} onDrop={() => client.drop()} team={myTeam} training={training} />

      <MatchSheet visible={menu} title={t('nightfall.pause.title')} onClose={() => setMenu(false)}>
        <ScrollView style={{ flexShrink: 1 }}>
          <ActionList
            onClose={() => setMenu(false)}
            actions={[
            { key: 'resume', label: t('nightfall.pause.resume'), icon: 'play', onPress: () => setMenu(false) },
            { key: 'board', label: t('nightfall.pause.scoreboard'), icon: 'list', onPress: () => {
              setMenu(false);
              setBoard(true);
            } },
            ...(canBuy ? [{ key: 'buy', label: t('nightfall.pause.buy'), icon: 'cart-outline' as const, onPress: () => {
              setMenu(false);
              setBuy(true);
            } }] : []),
            { key: 'settings', label: t('nightfall.pause.settings'), icon: 'settings-outline', onPress: () => {
              setMenu(false);
              setSettingsOpen(true);
            } },
            ...(touch ? [{ key: 'layout', label: t('nightfall.layout.open'), icon: 'move' as const, onPress: () => {
              setMenu(false);
              setEditing(true);
            } }] : []),
            { key: 'leave', label: t('nightfall.pause.leave'), icon: 'exit-outline', danger: true, onPress: leave },
            ]}
          />
        </ScrollView>
      </MatchSheet>
      <MatchSheet visible={settingsOpen} title={t('nightfall.settings.title')} onClose={() => setSettingsOpen(false)}>
        <ScrollView style={{ flexShrink: 1 }}>
          <SettingsPanel
            onEditLayout={touch ? () => {
              setSettingsOpen(false);
              setEditing(true);
            } : undefined}
          />
        </ScrollView>
      </MatchSheet>
      {editing ? <HudEditor live onClose={() => setEditing(false)} /> : null}
    </GestureHandlerRootView>
  );
}
