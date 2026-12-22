import { memo, useEffect, useMemo, useReducer, useRef } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import Svg, { Circle, Defs, Line, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { formatNumber, useT } from '@/core/i18n';
import { displayText, useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';

import { clockText, useHudPart, useNightfallHud, type HudFrame } from '../client/hud.ts';
import { useWorn } from '@/features/rewards';
import { CROSSHAIRS, type CrossShape } from '../skins.ts';
import { nowMs, useNightfallNet } from '../client/net.ts';
import type { CrosshairColor } from '../client/settingsModel.ts';
import type { Team } from '../engine/map.ts';
import { INDUSTRIAL_DISTRICT } from '../engine/map.ts';
import { SLOT } from '../engine/protocol.ts';
import { WEAPONS, isWeaponId } from '../engine/weapons.ts';

/**
 * In-match HUD: score and round clock with the bomb state (top), minimap, health, armour and money (top left), kill feed (top
 * right), crosshair that opens with the real inaccuracy, hit marker, damage direction, plant / defuse progress, scope, the weapon
 * bar with ammo, and the round-end banner. Reads the frame the stage writes ten times a second: every part takes only its own numbers
 * and stands still while they do, and nothing the size of the screen is drawn again and again (phones paint such pictures by hand).
 */
const createStyles = (t: Theme) => ({
  pill: { paddingHorizontal: t.spacing.md, paddingVertical: 4, borderRadius: t.radius.md, borderWidth: 1, borderColor: t.colors.borderStrong, backgroundColor: t.colors.overlay, alignItems: 'center' as const },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm },
  light: { color: t.colors.onHud },
  dim: { color: t.colors.onHud, opacity: 0.7 },
  num: { color: t.colors.onHud, ...displayText(t), fontVariant: ['tabular-nums' as const] },
  big: { color: t.colors.onHud, fontSize: 22, lineHeight: 26, ...displayText(t), fontVariant: ['tabular-nums' as const] },
  timer: { color: t.colors.onHud, fontSize: 20, lineHeight: 24, ...displayText(t), fontVariant: ['tabular-nums' as const], minWidth: 54, textAlign: 'center' as const },
  danger: { color: t.colors.danger },
  att: { color: t.colors.warning },
  def: { color: t.colors.info },
  feedRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, paddingHorizontal: t.spacing.sm, paddingVertical: 2, borderRadius: t.radius.sm, backgroundColor: t.colors.overlay },
  feedMine: { borderWidth: 1, borderColor: t.colors.danger },
  bar: { height: 6, borderRadius: 3, backgroundColor: t.colors.hudLine, overflow: 'hidden' as const },
  fill: { height: 6, borderRadius: 3 },
  slot: { paddingHorizontal: t.spacing.sm, paddingVertical: 3, borderRadius: t.radius.sm, backgroundColor: t.colors.overlay, borderWidth: 1, borderColor: 'transparent' },
  slotOn: { borderColor: t.colors.primary },
  banner: { paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.sm, borderRadius: t.radius.lg, backgroundColor: t.colors.overlay, alignItems: 'center' as const, gap: 2 },
  bannerText: { color: t.colors.onHud, fontSize: 20, lineHeight: 24, ...displayText(t), textAlign: 'center' as const },
  killNote: { paddingHorizontal: t.spacing.md, paddingVertical: 3, borderRadius: t.radius.sm, backgroundColor: t.colors.overlay },
  killName: { color: t.colors.onHud, fontSize: 15, lineHeight: 19, ...displayText(t), letterSpacing: 0.5, maxWidth: 220 },
  killMore: { color: t.colors.warning, fontWeight: '800' as const, letterSpacing: 1 },
  scope: { position: 'absolute' as const, backgroundColor: t.colors.background },
});

const CROSS_COLOR = (c: CrosshairColor, colors: Theme['colors']): string =>
  ({ white: colors.onHud, green: colors.success, yellow: colors.warning, cyan: colors.info, red: colors.danger })[c];

interface Props {
  fovDeg: number;
  crosshairColor: CrosshairColor;
  crosshairSize: number;
  showMinimap: boolean;
  showFps: boolean;
  /** Space kept free at the bottom for the touch controls. */
  bottomInset: number;
  topInset: number;
}

export const NightfallHud = memo(function NightfallHud(p: Props) {
  const ready = useNightfallHud((s) => s.frame.ready);
  const scoped = useNightfallHud((s) => s.frame.scoped);
  const { width, height } = useWindowDimensions();
  if (!ready) return null;
  const landscape = width > height;
  const mapSize = Math.round(Math.min(landscape ? height * 0.34 : width * 0.32, 150));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {scoped ? <ScopeOverlay /> : null}
      <Crosshair fovDeg={p.fovDeg} color={p.crosshairColor} size={p.crosshairSize} />
      <HurtBlades />
      <DamageEdge />
      <Hits />
      <View style={{ position: 'absolute', top: p.topInset + 6, left: 0, right: 0, alignItems: 'center' }}>
        <TopBar />
      </View>
      <View style={{ position: 'absolute', top: p.topInset + 6, left: 10, gap: 6 }}>
        {p.showMinimap ? <Minimap size={mapSize} /> : null}
        <Vitals />
      </View>
      <View style={{ position: 'absolute', top: p.topInset + 52, right: 10, alignItems: 'flex-end', gap: 3 }}>
        <KillFeed />
        {p.showFps ? <Stats /> : null}
      </View>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: p.bottomInset + 8, alignItems: 'center', gap: 6 }}>
        <ActionBar />
        <WeaponBar />
      </View>
      <Banners top={landscape ? height * 0.22 : height * 0.26} />
    </View>
  );
});

/** The hit marker and the kill note: the same object until the next hit. */
function Hits() {
  const t = useT();
  const hit = useNightfallHud((s) => s.frame.hitMarker);
  const note = useNightfallHud((s) => s.frame.killNote);
  return (
    <>
      {hit ? <HitMarker hit={hit} headshotLabel={t('nightfall.hud.headshot')} /> : null}
      {note ? <KillNote note={note} /> : null}
    </>
  );
}

function TopBar() {
  const frame = useHudPart((f) => ({ phase: f.phase, matesAlive: f.matesAlive, enemiesAlive: f.enemiesAlive, myTeam: f.myTeam, scoreA: f.scoreA, scoreD: f.scoreD, bombSite: f.bombSite, clock: clockText(f.phase === 'buy' ? f.buyLeft : f.timeLeft) }));
  const t = useT();
  const styles = useStyles(createStyles);
  const training = useNightfallNet((s) => s.match?.mode === 'training');
  const planted = frame.phase === 'planted';
  const attLeft = frame.myTeam === 'attackers' ? frame.matesAlive : frame.enemiesAlive;
  const defLeft = frame.myTeam === 'defenders' ? frame.matesAlive : frame.enemiesAlive;
  if (training) {
    return (
      <View style={[styles.pill, { alignItems: 'center' }]}>
        <Text style={styles.timer}>{t('nightfall.hud.training')}</Text>
        <Text variant="caption" style={styles.dim}>{t('nightfall.hud.targets', { count: frame.enemiesAlive })}</Text>
        <Text variant="caption" style={styles.dim}>{t('nightfall.hud.trainingHint')}</Text>
      </View>
    );
  }
  return (
    <View style={[styles.pill, styles.row]}>
      <View style={{ alignItems: 'center' }}>
        <Text style={[styles.big, styles.att]}>{formatNumber(frame.scoreA)}</Text>
        <Text variant="caption" style={styles.dim}>{t('nightfall.hud.alive', { count: attLeft })}</Text>
      </View>
      <View style={{ alignItems: 'center', minWidth: 74 }}>
        {planted ? <Icon name="flame" size={16} tone="danger" /> : null}
        <Text style={[styles.timer, planted && styles.danger]}>{frame.clock}</Text>
        <Text variant="caption" style={styles.dim} numberOfLines={1}>
          {planted && frame.bombSite ? t('nightfall.hud.plantedAt', { site: frame.bombSite }) : t(`nightfall.phase.${frame.phase}`)}
        </Text>
      </View>
      <View style={{ alignItems: 'center' }}>
        <Text style={[styles.big, styles.def]}>{formatNumber(frame.scoreD)}</Text>
        <Text variant="caption" style={styles.dim}>{t('nightfall.hud.alive', { count: defLeft })}</Text>
      </View>
    </View>
  );
}

function Vitals() {
  const frame = useHudPart((f) => ({ alive: f.alive, hp: f.hp, armor: f.armor, helmet: f.helmet, kit: f.kit, money: f.money }));
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  if (!frame.alive) return null;
  const hpColor = frame.hp > 50 ? colors.success : frame.hp > 25 ? colors.warning : colors.danger;
  return (
    <View style={[styles.pill, { alignItems: 'stretch', gap: 3, minWidth: 128 }]}>
      <View style={styles.row}>
        <Icon name="add-circle" size={14} color={hpColor} />
        <Text style={styles.num} accessibilityLabel={t('nightfall.hud.health')}>{formatNumber(frame.hp)}</Text>
        <Icon name="shield" size={14} color={colors.info} />
        <Text style={styles.num} accessibilityLabel={t('nightfall.hud.armor')}>{formatNumber(frame.armor)}</Text>
        {frame.helmet ? <Icon name="shield-checkmark" size={14} color={colors.info} /> : null}
        {frame.kit ? <Icon name="construct" size={14} color={colors.success} /> : null}
      </View>
      <View style={styles.bar}>
        <View style={[styles.fill, { width: `${frame.hp}%`, backgroundColor: hpColor }]} />
      </View>
      <Text style={[styles.num, { color: colors.success }]}>{t('nightfall.hud.money', { amount: formatNumber(frame.money) })}</Text>
    </View>
  );
}

const FEED_MS = 8000;

function KillFeed() {
  const t = useT();
  const styles = useStyles(createStyles);
  const feed = useNightfallNet((s) => s.feed);
  // Lines leave after eight seconds, also when nothing else happens.
  const [, again] = useReducer((n: number) => n + 1, 0);
  const waiting = feed.some((f) => nowMs() - f.at < FEED_MS);
  useEffect(() => {
    if (!waiting) return undefined;
    const id = setInterval(again, 500);
    return () => clearInterval(id);
  }, [waiting]);
  return (
    <>
      {feed.filter((f) => nowMs() - f.at < FEED_MS).map((f) => (
        <View key={f.id} style={[styles.feedRow, f.mine && styles.feedMine]}>
          {f.killer ? <Text variant="caption" style={teamStyle(styles, f.killerTeam)} numberOfLines={1}>{f.killer}</Text> : null}
          <Text variant="caption" style={styles.dim}>{weaponLabel(t, f.weapon)}</Text>
          {f.headshot ? <Icon name="locate" size={12} tone="danger" /> : null}
          <Text variant="caption" style={teamStyle(styles, f.victimTeam)} numberOfLines={1}>{f.victim}</Text>
        </View>
      ))}
    </>
  );
}

function teamStyle(styles: ReturnType<typeof createStyles>, team: Team | null) {
  return team === 'attackers' ? styles.att : team === 'defenders' ? styles.def : styles.light;
}

export function weaponLabel(t: ReturnType<typeof useT>, w: string): string {
  if (isWeaponId(w)) return t(`nightfall.weapons.${w}`);
  if (w === 'he' || w === 'smoke' || w === 'bomb') return t(`nightfall.items.${w}`);
  return t('nightfall.items.world');
}

function Stats() {
  const frame = useHudPart((f) => ({ fps: f.fps, ping: f.ping, worst: f.worst }));
  const t = useT();
  const styles = useStyles(createStyles);
  return (
    <View style={styles.pill}>
      <Text variant="caption" style={styles.dim}>{t('nightfall.hud.fpsPing', { fps: frame.fps, ping: frame.ping, worst: frame.worst })}</Text>
    </View>
  );
}

function ActionBar() {
  const frame = useHudPart((f) => ({ doing: f.action?.k ?? null, done: Math.round((f.action?.p ?? 0) * 100), canUse: f.canUse, myTeam: f.myTeam, reload: f.reload < 0 ? -1 : Math.round(f.reload * 100) }));
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  if (frame.doing) {
    return (
      <View style={[styles.pill, { minWidth: 200, gap: 4 }]}>
        <Text variant="caption" style={styles.light}>{t(frame.doing === 'plant' ? 'nightfall.hud.planting' : 'nightfall.hud.defusing')}</Text>
        <View style={[styles.bar, { alignSelf: 'stretch' }]}>
          <View style={[styles.fill, { width: `${frame.done}%`, backgroundColor: frame.doing === 'plant' ? colors.warning : colors.info }]} />
        </View>
      </View>
    );
  }
  if (frame.canUse) {
    return (
      <View style={styles.pill}>
        <Text variant="caption" style={styles.light}>{t(frame.myTeam === 'attackers' ? 'nightfall.hud.holdToPlant' : 'nightfall.hud.holdToDefuse')}</Text>
      </View>
    );
  }
  if (frame.reload >= 0) {
    return (
      <View style={[styles.pill, { minWidth: 120, gap: 4 }]}>
        <Text variant="caption" style={styles.light}>{t('nightfall.hud.reloading')}</Text>
        <View style={[styles.bar, { alignSelf: 'stretch' }]}>
          <View style={[styles.fill, { width: `${frame.reload}%`, backgroundColor: colors.onHud }]} />
        </View>
      </View>
    );
  }
  return null;
}

function WeaponBar() {
  const frame = useHudPart((f) => ({ alive: f.alive, primary: f.primary, secondary: f.secondary, he: f.he, smoke: f.smoke, bomb: f.bomb, slot: f.slot, held: f.held, mag: f.mag, reserve: f.reserve }));
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  if (!frame.alive) return null;
  const slots: { slot: number; label: string }[] = [];
  if (frame.primary) slots.push({ slot: SLOT.PRIMARY, label: t(`nightfall.weapons.${frame.primary}`) });
  if (frame.secondary) slots.push({ slot: SLOT.SECONDARY, label: t(`nightfall.weapons.${frame.secondary}`) });
  slots.push({ slot: SLOT.KNIFE, label: t('nightfall.weapons.knife') });
  if (frame.he) slots.push({ slot: SLOT.HE, label: t('nightfall.items.he') });
  if (frame.smoke) slots.push({ slot: SLOT.SMOKE, label: t('nightfall.items.smoke') });
  if (frame.bomb) slots.push({ slot: SLOT.BOMB, label: t('nightfall.items.bomb') });
  const gun = frame.held && isWeaponId(frame.held) && frame.held !== 'knife' ? WEAPONS[frame.held] : null;
  return (
    <View style={[styles.row, { flexWrap: 'wrap', justifyContent: 'center' }]}>
      {slots.map((s) => (
        <View key={s.slot} style={[styles.slot, s.slot === frame.slot && styles.slotOn]}>
          <Text variant="caption" style={s.slot === frame.slot ? styles.light : styles.dim} numberOfLines={1}>{s.label}</Text>
        </View>
      ))}
      {gun ? (
        <View style={[styles.slot, styles.row]}>
          <Text style={[styles.big, frame.mag === 0 && styles.danger]}>{formatNumber(frame.mag)}</Text>
          <Text style={styles.dim}>{`/ ${formatNumber(frame.reserve)}`}</Text>
          <Icon name="ellipse" size={8} color={frame.mag <= gun.mag * 0.25 ? colors.danger : colors.onHud} />
        </View>
      ) : null}
    </View>
  );
}

function Banners({ top }: { top: number }) {
  const frame = useHudPart((f) => ({ win: f.roundEnd?.win ?? null, why: f.roundEnd?.why ?? null, phase: f.phase, round: f.round, myTeam: f.myTeam, alive: f.alive, spectating: f.spectating, lagging: f.lagging }));
  const t = useT();
  const styles = useStyles(createStyles);
  const training = useNightfallNet((s) => s.match?.mode === 'training');
  let title: string | null = null;
  let sub: string | null = null;
  if (frame.win && frame.why) {
    const won = frame.win === frame.myTeam;
    title = t(frame.win === 'attackers' ? 'nightfall.round.attackersWin' : 'nightfall.round.defendersWin');
    sub = `${t(`nightfall.round.why.${frame.why}`)} · ${t(won ? 'nightfall.round.youWon' : 'nightfall.round.youLost')}`;
    if (frame.phase === 'half') sub = `${sub} · ${t('nightfall.round.halfTime')}`;
  } else if (frame.phase === 'buy' && frame.round > 0) {
    title = t('nightfall.round.number', { n: frame.round });
    sub = t(frame.myTeam === 'attackers' ? 'nightfall.round.goalAttack' : 'nightfall.round.goalDefend');
  } else if (!frame.alive && frame.spectating) {
    sub = t('nightfall.hud.spectating', { name: frame.spectating });
  } else if (!frame.alive) {
    sub = t(training ? 'nightfall.hud.respawning' : 'nightfall.hud.dead');
  }
  return (
    <>
      {title || sub ? (
        <View style={{ position: 'absolute', top, left: 0, right: 0, alignItems: 'center' }}>
          <View style={styles.banner}>
            {title ? <Text style={styles.bannerText}>{title}</Text> : null}
            {sub ? <Text variant="caption" style={styles.light}>{sub}</Text> : null}
          </View>
        </View>
      ) : null}
      {frame.lagging ? (
        <View style={{ position: 'absolute', top: top + 70, left: 0, right: 0, alignItems: 'center' }}>
          <View style={styles.banner}>
            <Text variant="caption" style={styles.danger}>{t('nightfall.hud.connectionProblem')}</Text>
          </View>
        </View>
      ) : null}
    </>
  );
}

/** Four strokes that open with the real inaccuracy, and a dot: small plain views, so moving them costs next to nothing. */
export function CrossArt({ shape, color, reach }: { shape: CrossShape; color: string; reach: number }) {
  const r = Math.max(4, reach);
  const s = r * 2 + 6;
  const c = s / 2;
  const line = { stroke: color, strokeWidth: 2, fill: 'none' as const, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const k = r * 0.45;
  return (
    <Svg width={s} height={s} style={{ position: 'absolute', left: -c, top: -c }}>
      {shape === 'dot' ? <Circle cx={c} cy={c} r={3.4} fill={color} />
        : shape === 'circle' ? <Circle cx={c} cy={c} r={r} {...line} />
          : shape === 'chevron' ? <Path d={`M${c - r} ${c + r}L${c} ${c + 5}L${c + r} ${c + r}`} {...line} />
            : shape === 'corners' ? <Path d={`M${c - r} ${c - r + k}V${c - r}H${c - r + k}M${c + r - k} ${c - r}H${c + r}V${c - r + k}M${c + r} ${c + r - k}V${c + r}H${c + r - k}M${c - r + k} ${c + r}H${c - r}V${c + r - k}`} {...line} />
              : <Path d={`M${c} ${c - r}L${c + r} ${c}L${c} ${c + r}L${c - r} ${c}Z`} {...line} />}
    </Svg>
  );
}

function Crosshair({ fovDeg, color, size }: { fovDeg: number; color: CrosshairColor; size: number }) {
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const vfov = 2 * Math.atan(Math.tan((fovDeg * Math.PI) / 360) / (width / height));
  const f = useHudPart((x) => ({
    cross: x.alive && !x.scoped && x.aim < 0.6 && x.held !== null,
    dot: x.alive && !x.scoped && x.aim >= 0.6,
    // In half points: a hand that trembles does not move it.
    gap: Math.round(Math.max(3, (Math.tan(x.spread) / Math.tan(vfov / 2)) * (height / 2)) * 2) / 2,
  }));
  const own = CROSSHAIRS[useWorn('nightfall').crosshair ?? ''];
  const backgroundColor = own?.color ?? CROSS_COLOR(color, colors);
  const len = 7 * size;
  const arm = (w: number, h: number, x: number, y: number) => <View style={{ position: 'absolute', width: w, height: h, left: -w / 2, top: -h / 2, backgroundColor, transform: [{ translateX: x }, { translateY: y }] }} />;
  const r = f.cross ? 1.2 : 1.8;
  if (!f.cross && !f.dot) return null;
  return (
    <View style={{ position: 'absolute', left: width / 2, top: height / 2, width: 0, height: 0 }}>
      {f.cross && own && own.shape !== 'cross' ? <CrossArt shape={own.shape} color={own.color} reach={f.gap + len * 0.7} /> : f.cross ? (
        <>
          {arm(len, 2, -f.gap - len / 2, 0)}
          {arm(len, 2, f.gap + len / 2, 0)}
          {arm(2, len, 0, -f.gap - len / 2)}
          {arm(2, len, 0, f.gap + len / 2)}
        </>
      ) : null}
      <View style={{ position: 'absolute', width: r * 2, height: r * 2, left: -r, top: -r, borderRadius: r, backgroundColor }} />
    </View>
  );
}

/** A blade of red around the centre pointing where the damage came from (0 = in front), thick in the middle, sharp at the ends. */
const Blade = memo(function Blade({ size }: { size: number }) {
  const { colors } = useTheme();
  const r = size / 2 / 1.24;
  const p = (ang: number, rr: number) => `${size / 2 + Math.cos(ang) * rr} ${size / 2 + Math.sin(ang) * rr}`;
  const mid = -Math.PI / 2;
  const h = Math.ceil(size * 0.2);
  return (
    <Svg width={size} height={h} style={{ position: 'absolute', left: 0, top: 0 }}>
      <Path d={`M ${p(mid - 0.42, r)} Q ${p(mid, r * 1.24)} ${p(mid + 0.42, r)} Q ${p(mid, r * 1.08)} ${p(mid - 0.42, r)} Z`} fill={colors.danger} />
    </Svg>
  );
});

function HurtBlades() {
  const { width, height } = useWindowDimensions();
  const hurt = useNightfallHud(useShallow((s) => s.frame.hurt));
  const size = Math.round(Math.min(width, height) * 0.24 * 1.24 * 2);
  return (
    <>
      {hurt.map((h, i) => (
        <View
          key={i}
          style={{ position: 'absolute', width: size, height: size, left: (width - size) / 2, top: (height - size) / 2, opacity: 0.9 * Math.max(0, 1 - h.age / 1.6) ** 1.5, transform: [{ rotate: `${-h.a}rad` }] }}
        >
          <Blade size={size} />
        </View>
      ))}
    </>
  );
}

/** Four strokes that snap in around the crosshair with every hit; red and wider for a kill, gold for the head. */
function HitMarker({ hit, headshotLabel }: { hit: NonNullable<HudFrame['hitMarker']>; headshotLabel: string }) {
  const { colors } = useTheme();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    const a = Animated.timing(v, { toValue: 1, duration: hit.kill ? 520 : 300, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [hit.seq, hit.kill, v]);
  const c = hit.kill ? colors.danger : hit.hs ? colors.warning : colors.onHud;
  const w = hit.kill ? 3.4 : hit.hs ? 3 : 2.2;
  const S = 64;
  const m = S / 2;
  const lo = 8;
  const hi = hit.kill ? 21 : 17;
  return (
    <Animated.View
      accessibilityLabel={hit.hs ? headshotLabel : undefined}
      style={{
        position: 'absolute',
        left: '50%',
        top: '50%',
        width: S,
        height: S,
        marginLeft: -m,
        marginTop: -m,
        opacity: v.interpolate({ inputRange: [0, 0.45, 1], outputRange: [1, 1, 0] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 0.25, 1], outputRange: [hit.kill ? 1.9 : 1.5, 1, 0.94] }) }],
      }}
    >
      <Svg width={S} height={S}>
        <Path
          d={`M${m - lo} ${m - lo} L${m - hi} ${m - hi} M${m + lo} ${m - lo} L${m + hi} ${m - hi} M${m - lo} ${m + lo} L${m - hi} ${m + hi} M${m + lo} ${m + lo} L${m + hi} ${m + hi}`}
          stroke={c}
          strokeWidth={w}
          strokeLinecap="round"
        />
      </Svg>
    </Animated.View>
  );
}

/** Under the crosshair: who was just taken out, and how many in a row. */
function KillNote({ note }: { note: NonNullable<HudFrame['killNote']> }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    const a = Animated.timing(v, { toValue: 1, duration: 2200, easing: Easing.linear, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [note.seq, v]);
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: '61%',
        alignItems: 'center',
        gap: 2,
        opacity: v.interpolate({ inputRange: [0, 0.05, 0.8, 1], outputRange: [0, 1, 1, 0] }),
        transform: [{ translateY: v.interpolate({ inputRange: [0, 0.08, 1], outputRange: [12, 0, -4] }) }, { scale: v.interpolate({ inputRange: [0, 0.08, 1], outputRange: [1.25, 1, 1] }) }],
      }}
    >
      <View style={[styles.row, styles.killNote]}>
        <Icon name={note.hs ? 'locate' : 'close'} size={14} tone="danger" />
        <Text style={styles.killName} numberOfLines={1}>{note.name}</Text>
      </View>
      {note.hs || note.streak > 1 ? (
        <Text variant="caption" style={styles.killMore}>
          {note.streak > 1 ? t('nightfall.hud.streak', { n: note.streak }) : t('nightfall.hud.headshot')}
        </Text>
      ) : null}
    </Animated.View>
  );
}

/** Red edge of the screen where the 3D picture has no finishing pass (low graphics): one picture, only its strength changes. */
function DamageEdge() {
  const level = useNightfallHud((s) => (s.frame.edge > 0.02 ? Math.min(0.8, Math.round(s.frame.edge * 25) / 25) : 0));
  if (level <= 0) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { opacity: level }]}>
      <RedEdge />
    </View>
  );
}

const RedEdge = memo(function RedEdge() {
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
      <Defs>
        <RadialGradient id="nfEdge" cx="50%" cy="50%" r="62%">
          <Stop offset="0.55" stopColor={colors.danger} stopOpacity={0} />
          <Stop offset="1" stopColor={colors.danger} stopOpacity={0.85} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill="url(#nfEdge)" />
    </Svg>
  );
});

const ScopeOverlay = memo(function ScopeOverlay() {
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const r = Math.min(width, height) * 0.46;
  const cx = width / 2;
  const cy = height / 2;
  // Black around a round lens, with a fine cross.
  const d = `M0 0 H${width} V${height} H0 Z M${cx - r} ${cy} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0 Z`;
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
      <Path d={d} fill={colors.background} fillRule="evenodd" />
      <Line x1={cx - r} y1={cy} x2={cx + r} y2={cy} stroke={colors.background} strokeWidth={1.5} />
      <Line x1={cx} y1={cy - r} x2={cx} y2={cy + r} stroke={colors.background} strokeWidth={1.5} />
      <Circle cx={cx} cy={cy} r={r} stroke={colors.background} strokeWidth={6} fill="none" />
    </Svg>
  );
});

/** The district from above: some hundred rectangles, drawn once. Players are small views that move over it. */
const MinimapBase = memo(function MinimapBase({ size, w, h }: { size: number; w: number; h: number }) {
  const { colors } = useTheme();
  const m = INDUSTRIAL_DISTRICT;
  const view = useMemo(() => {
    const b = m.bounds;
    const k = size / Math.max(b.x1 - b.x0, b.z1 - b.z0);
    const px = (x: number) => (x - b.x0) * k;
    const pz = (z: number) => (z - b.z0) * k;
    const rects = m.boxes
      .filter((x) => x.max[1] > 1 && x.min[1] < 2.5 && x.tag !== 'ground' && x.tag !== 'glass' && x.tag !== 'roof' && x.tag !== 'floor')
      .map((x) => ({ x: px(x.min[0]), y: pz(x.min[2]), w: Math.max(1, (x.max[0] - x.min[0]) * k), h: Math.max(1, (x.max[2] - x.min[2]) * k) }));
    const sites = m.sites.map((s) => ({ id: s.id, x: px(s.x0), y: pz(s.z0), w: (s.x1 - s.x0) * k, h: (s.z1 - s.z0) * k }));
    return { rects, sites };
  }, [size, m]);
  return (
    <Svg width={w} height={h}>
      <Rect x={0} y={0} width={size} height={size} fill={colors.overlay} rx={6} />
      {view.sites.map((s) => (
        <Rect key={s.id} x={s.x} y={s.y} width={s.w} height={s.h} fill={colors.danger} opacity={0.18} />
      ))}
      {view.rects.map((r, i) => (
        <Rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={colors.hudLine} />
      ))}
      {view.sites.map((s) => (
        <SvgText key={`l${s.id}`} x={s.x + s.w / 2} y={s.y + s.h / 2 + 4} fontSize={11} fontWeight="bold" fill={colors.danger} textAnchor="middle">
          {s.id}
        </SvgText>
      ))}
    </Svg>
  );
});

const Fallen = memo(function Fallen() {
  const { colors } = useTheme();
  return (
    <Svg width={8} height={8} style={{ position: 'absolute', left: -4, top: -4 }}>
      <Path d="M1 1 L7 7 M7 1 L1 7" stroke={colors.textMuted} strokeWidth={1.5} />
    </Svg>
  );
});

function Minimap({ size }: { size: number }) {
  const t = useT();
  const b = INDUSTRIAL_DISTRICT.bounds;
  const k = size / Math.max(b.x1 - b.x0, b.z1 - b.z0);
  const w = Math.ceil((b.x1 - b.x0) * k);
  const h = Math.ceil((b.z1 - b.z0) * k);
  return (
    <View accessibilityLabel={t('nightfall.hud.minimap')} style={{ width: w, height: h, overflow: 'hidden' }}>
      <MinimapBase size={size} w={w} h={h} />
      <MinimapDots k={k} />
    </View>
  );
}

function MinimapDots({ k }: { k: number }) {
  const { colors } = useTheme();
  const b = INDUSTRIAL_DISTRICT.bounds;
  const dots = useNightfallHud((s) => s.frame.dots);
  const bomb = useNightfallHud((s) => s.frame.bombDot);
  const attacker = useNightfallHud((s) => s.frame.myTeam === 'attackers');
  const mate = attacker ? colors.warning : colors.info;
  const at = (x: number, z: number) => [{ translateX: (x - b.x0) * k }, { translateY: (z - b.z0) * k }];
  return (
    <>
      {bomb ? <View style={{ position: 'absolute', left: -3, top: -3, width: 6, height: 6, backgroundColor: colors.danger, transform: at(bomb.x, bomb.z) }} /> : null}
      {dots.map((d, i) => {
        const r = d.kind === 'me' ? 3.5 : 3;
        const backgroundColor = d.kind === 'me' ? colors.onHud : d.kind === 'mate' ? mate : colors.danger;
        return (
          <View key={i} style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0, transform: d.kind === 'dead' ? at(d.x, d.z) : [...at(d.x, d.z), { rotate: `${-d.yaw}rad` }] }}>
            {d.kind === 'dead' ? (
              <Fallen />
            ) : (
              <>
                <View style={{ position: 'absolute', left: -1, top: -7, width: 2, height: 7, backgroundColor }} />
                <View style={{ position: 'absolute', left: -r, top: -r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor }} />
              </>
            )}
          </View>
        );
      })}
    </>
  );
}
