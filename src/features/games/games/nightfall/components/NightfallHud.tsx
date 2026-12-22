import { memo, useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { formatNumber, useT } from '@/core/i18n';
import { displayText, useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';

import { clockText, useNightfallHud, type HudFrame } from '../client/hud.ts';
import { nowMs, useNightfallNet } from '../client/net.ts';
import type { CrosshairColor } from '../client/settingsModel.ts';
import type { Team } from '../engine/map.ts';
import { INDUSTRIAL_DISTRICT } from '../engine/map.ts';
import { SLOT } from '../engine/protocol.ts';
import { WEAPONS, isWeaponId } from '../engine/weapons.ts';

/**
 * In-match HUD: score and round clock with the bomb state (top), minimap, health, armour and money (top left), kill feed (top
 * right), crosshair that opens with the real inaccuracy, hit marker, damage direction, plant / defuse progress, scope, the weapon
 * bar with ammo, and the round-end banner. Reads the frame the stage writes ten times a second.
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

export function NightfallHud(p: Props) {
  const frame = useNightfallHud((s) => s.frame);
  const { width, height } = useWindowDimensions();
  if (!frame.ready) return null;
  const landscape = width > height;
  const mapSize = Math.round(Math.min(landscape ? height * 0.34 : width * 0.32, 150));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {frame.scoped ? <ScopeOverlay /> : null}
      <Center frame={frame} fovDeg={p.fovDeg} color={p.crosshairColor} size={p.crosshairSize} />
      <View style={{ position: 'absolute', top: p.topInset + 6, left: 0, right: 0, alignItems: 'center' }}>
        <TopBar frame={frame} />
      </View>
      <View style={{ position: 'absolute', top: p.topInset + 6, left: 10, gap: 6 }}>
        {p.showMinimap ? <Minimap frame={frame} size={mapSize} /> : null}
        <Vitals frame={frame} />
      </View>
      <View style={{ position: 'absolute', top: p.topInset + 52, right: 10, alignItems: 'flex-end', gap: 3 }}>
        <KillFeed />
        {p.showFps ? <Stats frame={frame} /> : null}
      </View>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: p.bottomInset + 8, alignItems: 'center', gap: 6 }}>
        <ActionBar frame={frame} />
        <WeaponBar frame={frame} />
      </View>
      <Banners frame={frame} top={landscape ? height * 0.22 : height * 0.26} />
    </View>
  );
}

function TopBar({ frame }: { frame: HudFrame }) {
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
        <Text style={[styles.timer, planted && styles.danger]}>{clockText(frame.phase === 'buy' ? frame.buyLeft : frame.timeLeft)}</Text>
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

function Vitals({ frame }: { frame: HudFrame }) {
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

function KillFeed() {
  const t = useT();
  const styles = useStyles(createStyles);
  const feed = useNightfallNet((s) => s.feed);
  return (
    <>
      {feed.filter((f) => nowMs() - f.at < 8000).map((f) => (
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

function Stats({ frame }: { frame: HudFrame }) {
  const t = useT();
  const styles = useStyles(createStyles);
  return (
    <View style={styles.pill}>
      <Text variant="caption" style={styles.dim}>{t('nightfall.hud.fpsPing', { fps: frame.fps, ping: frame.ping })}</Text>
    </View>
  );
}

function ActionBar({ frame }: { frame: HudFrame }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  if (frame.action) {
    return (
      <View style={[styles.pill, { minWidth: 200, gap: 4 }]}>
        <Text variant="caption" style={styles.light}>{t(frame.action.k === 'plant' ? 'nightfall.hud.planting' : 'nightfall.hud.defusing')}</Text>
        <View style={[styles.bar, { alignSelf: 'stretch' }]}>
          <View style={[styles.fill, { width: `${Math.round(frame.action.p * 100)}%`, backgroundColor: frame.action.k === 'plant' ? colors.warning : colors.info }]} />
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
          <View style={[styles.fill, { width: `${Math.round(frame.reload * 100)}%`, backgroundColor: colors.onHud }]} />
        </View>
      </View>
    );
  }
  return null;
}

function WeaponBar({ frame }: { frame: HudFrame }) {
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

function Banners({ frame, top }: { frame: HudFrame; top: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const training = useNightfallNet((s) => s.match?.mode === 'training');
  let title: string | null = null;
  let sub: string | null = null;
  if (frame.roundEnd) {
    const won = frame.roundEnd.win === frame.myTeam;
    title = t(frame.roundEnd.win === 'attackers' ? 'nightfall.round.attackersWin' : 'nightfall.round.defendersWin');
    sub = `${t(`nightfall.round.why.${frame.roundEnd.why}`)} · ${t(won ? 'nightfall.round.youWon' : 'nightfall.round.youLost')}`;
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

function Center({ frame, fovDeg, color, size }: { frame: HudFrame; fovDeg: number; color: CrosshairColor; size: number }) {
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const c = CROSS_COLOR(color, colors);
  const cx = width / 2;
  const cy = height / 2;
  const vfov = 2 * Math.atan(Math.tan((fovDeg * Math.PI) / 360) / (width / height));
  const gap = Math.max(3, (Math.tan(frame.spread) / Math.tan(vfov / 2)) * (height / 2));
  const len = 7 * size;
  const showCross = frame.alive && !frame.scoped && frame.aim < 0.6 && frame.held !== null;
  const hm = frame.hitMarker;
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
      {showCross ? (
        <>
          <Line x1={cx - gap - len} y1={cy} x2={cx - gap} y2={cy} stroke={c} strokeWidth={2} />
          <Line x1={cx + gap} y1={cy} x2={cx + gap + len} y2={cy} stroke={c} strokeWidth={2} />
          <Line x1={cx} y1={cy - gap - len} x2={cx} y2={cy - gap} stroke={c} strokeWidth={2} />
          <Line x1={cx} y1={cy + gap} x2={cx} y2={cy + gap + len} stroke={c} strokeWidth={2} />
          <Circle cx={cx} cy={cy} r={1.2} fill={c} />
        </>
      ) : null}
      {frame.alive && frame.aim >= 0.6 && !frame.scoped ? <Circle cx={cx} cy={cy} r={1.8} fill={c} /> : null}
      {hm ? (
        <>
          {[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([sx, sy]) => (
            <Line
              key={`${sx}${sy}`}
              x1={cx + (sx as number) * 6}
              y1={cy + (sy as number) * 6}
              x2={cx + (sx as number) * 13}
              y2={cy + (sy as number) * 13}
              stroke={hm.kill ? colors.danger : hm.hs ? colors.warning : colors.onHud}
              strokeWidth={hm.kill ? 3 : 2}
              opacity={1 - hm.age * 1.6}
            />
          ))}
        </>
      ) : null}
      {frame.hurt.map((h, i) => {
        // An arc around the centre pointing where the damage came from (0 = in front).
        const r = Math.min(width, height) * 0.22;
        const a0 = -Math.PI / 2 - h.a - 0.35;
        const a1 = -Math.PI / 2 - h.a + 0.35;
        const d = `M ${cx + Math.cos(a0) * r} ${cy + Math.sin(a0) * r} A ${r} ${r} 0 0 1 ${cx + Math.cos(a1) * r} ${cy + Math.sin(a1) * r}`;
        return <Path key={i} d={d} stroke={colors.danger} strokeWidth={6} fill="none" opacity={Math.max(0, 1 - h.age / 1.6)} />;
      })}
    </Svg>
  );
}

function ScopeOverlay() {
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
}

const MinimapBase = memo(function MinimapBase({ size }: { size: number }) {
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
    <>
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
    </>
  );
});

function Minimap({ frame, size }: { frame: HudFrame; size: number }) {
  const { colors } = useTheme();
  const t = useT();
  const b = INDUSTRIAL_DISTRICT.bounds;
  const k = size / Math.max(b.x1 - b.x0, b.z1 - b.z0);
  const px = (x: number) => (x - b.x0) * k;
  const pz = (z: number) => (z - b.z0) * k;
  return (
    <View accessibilityLabel={t('nightfall.hud.minimap')}>
      <Svg width={Math.ceil((b.x1 - b.x0) * k)} height={Math.ceil((b.z1 - b.z0) * k)}>
        <MinimapBase size={size} />
        {frame.bombDot ? <Rect x={px(frame.bombDot.x) - 3} y={pz(frame.bombDot.z) - 3} width={6} height={6} fill={colors.danger} /> : null}
        {frame.dots.map((d, i) => {
          const x = px(d.x);
          const y = pz(d.z);
          if (d.kind === 'dead') return <Path key={i} d={`M${x - 3} ${y - 3} L${x + 3} ${y + 3} M${x + 3} ${y - 3} L${x - 3} ${y + 3}`} stroke={colors.textMuted} strokeWidth={1.5} />;
          const fill = d.kind === 'me' ? colors.onHud : d.kind === 'mate' ? (frame.myTeam === 'attackers' ? colors.warning : colors.info) : colors.danger;
          const fx = x - Math.sin(d.yaw) * 7;
          const fy = y - Math.cos(d.yaw) * 7;
          return <Path key={i} d={`M${x} ${y} L${fx} ${fy}`} stroke={fill} strokeWidth={2} />;
        })}
        {frame.dots.map((d, i) =>
          d.kind === 'dead' ? null : (
            <Circle key={`c${i}`} cx={px(d.x)} cy={pz(d.z)} r={d.kind === 'me' ? 3.5 : 3} fill={d.kind === 'me' ? colors.onHud : d.kind === 'mate' ? (frame.myTeam === 'attackers' ? colors.warning : colors.info) : colors.danger} />
          ),
        )}
      </Svg>
    </View>
  );
}
