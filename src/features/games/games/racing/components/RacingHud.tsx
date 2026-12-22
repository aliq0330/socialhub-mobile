import { memo, type ReactNode } from 'react';
import { View } from 'react-native';

import { formatNumber, formatPercent, useT } from '@/core/i18n';
import { displayText, useStyles, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';

import { formatLapTime } from '../engine/best';
import { useHudPart, useRacingHud } from '../hudStore';
import { Minimap } from './Minimap';
import { SpeedGauge } from './SpeedGauge';

const createStyles = (t: Theme) => ({
  pill: { alignItems: 'center' as const, paddingHorizontal: t.spacing.md, paddingVertical: t.spacing.xs, borderRadius: t.radius.lg, borderBottomWidth: 4, borderBottomColor: t.colors.primary, backgroundColor: t.colors.overlay, gap: 1 },
  light: { color: t.colors.onAccent },
  big: { color: t.colors.onAccent, fontSize: 26, lineHeight: 30, ...displayText(t), fontVariant: ['tabular-nums' as const] },
  time: { color: t.colors.onAccent, fontSize: 18, lineHeight: 22, ...displayText(t), fontVariant: ['tabular-nums' as const] },
  center: { position: 'absolute' as const, left: 0, right: 0, alignItems: 'center' as const },
  count: { color: t.colors.onAccent, fontSize: 110, lineHeight: 120, ...displayText(t), textShadowColor: t.colors.primary, textShadowRadius: 26 },
  go: { color: t.colors.primary, fontSize: 84, lineHeight: 94, ...displayText(t), textShadowColor: t.colors.onAccent, textShadowRadius: 18 },
  banner: { paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.sm, borderRadius: t.radius.pill, backgroundColor: t.colors.overlay },
  bannerText: { color: t.colors.warning, fontSize: 22, lineHeight: 26, ...displayText(t), letterSpacing: 1 },
  danger: { color: t.colors.danger, fontSize: 26, lineHeight: 30, ...displayText(t), letterSpacing: 2 },
  map: { borderRadius: t.radius.md, backgroundColor: t.colors.overlay, padding: 2 },
  speedo: { alignItems: 'center' as const, gap: 2 },
  score: { color: t.colors.onAccent, paddingHorizontal: t.spacing.sm, paddingVertical: 2, borderRadius: t.radius.pill, backgroundColor: t.colors.overlay, overflow: 'hidden' as const },
});

/**
 * Where the HUD goes for a screen size. In landscape (iPhone about 844 x 390) there is little height, so the minimap shrinks, the
 * centre banners sit lower (below the lap pill) and the speedometer moves down between the left and right pads.
 */
export function hudLayout(width: number, height: number, top: number) {
  const landscape = width > height;
  return {
    landscape,
    mapSize: Math.round(landscape ? Math.min(96, height * 0.22) : Math.min(124, width * 0.3)),
    centerTop: top + (landscape ? Math.round(height * 0.36) : Math.min(220, height * 0.26)),
  };
}

/** The running time: the one number that changes with every update. */
const HudTime = memo(function HudTime() {
  const styles = useStyles(createStyles);
  const time = useRacingHud((s) => (s.frame ? formatLapTime(s.frame.time * 1000) : ''));
  return <Text style={styles.time}>{time}</Text>;
});

/** Top-centre race info. */
export const HudTop = memo(function HudTop() {
  const t = useT();
  const styles = useStyles(createStyles);
  const f = useHudPart((x) => ({ lap: x.lap, laps: x.laps, position: x.position, total: x.total, best: x.bestLapMs }));
  if (!f) return <View />;
  return (
    <View style={styles.pill} pointerEvents="none">
      <Text variant="caption" style={styles.light}>{t('games.racing.hud.lap', { lap: f.lap, laps: f.laps })}</Text>
      <Text style={styles.big}>{t('games.racing.hud.position', { position: f.position, total: f.total })}</Text>
      <HudTime />
      {f.best !== null ? <Text variant="caption" style={styles.light}>{t('games.racing.hud.bestLap', { time: formatLapTime(f.best) })}</Text> : null}
    </View>
  );
});

export const HudMap = memo(function HudMap({ trackId, size }: { trackId: string; size: number }) {
  const styles = useStyles(createStyles);
  const shown = useRacingHud((s) => s.frame !== null);
  if (!shown) return null;
  return (
    <View style={styles.map} pointerEvents="none">
      <Minimap trackId={trackId} size={size} />
    </View>
  );
});

/** Dial (revs, gear, speed, nitro tank) and drift score, centred above the pads. */
export const HudSpeed = memo(function HudSpeed({ showDrift, size = 132 }: { showDrift: boolean; size?: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const f = useHudPart((x) => ({ kmh: x.kmh, tenth: Math.round(x.nitro * 10) / 10, score: showDrift ? x.driftScore : 0 }));
  if (!f) return null;
  return (
    <View style={styles.speedo} pointerEvents="none" accessible accessibilityLabel={`${t('games.racing.hud.kmhValue', { speed: formatNumber(f.kmh) })}, ${t('games.racing.hud.nitro')} ${formatPercent(f.tenth)}`}>
      <SpeedGauge size={size} />
      {showDrift ? <Text variant="caption" style={styles.score}>{t('games.racing.hud.score', { points: formatNumber(f.score) })}</Text> : null}
    </View>
  );
});

/** Countdown, GO!, wrong way, drift points and checkpoint / lap flashes in the middle of the screen. */
export const HudCenter = memo(function HudCenter({ top }: { top: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const f = useHudPart((x) => ({
    count: x.phase === 'countdown' ? x.countdown : 0,
    go: x.phase === 'racing' && x.time < 0.9,
    wrongWay: x.wrongWay,
    combo: x.drifting ? x.driftCombo : 0,
    kind: x.flash?.kind ?? null,
    value: x.flash?.value ?? 0,
    checkpoints: x.checkpoints,
    lastLapMs: x.lastLapMs,
  }));
  if (!f) return null;
  let content: ReactNode = null;
  if (f.count > 0) content = <Text style={styles.count}>{formatNumber(f.count)}</Text>;
  else if (f.go) content = <Text style={styles.go}>{t('games.racing.hud.go')}</Text>;
  else if (f.wrongWay) content = <View style={styles.banner}><Text style={styles.danger}>{t('games.racing.hud.wrongWay')}</Text></View>;
  else if (f.combo > 0) content = <View style={styles.banner}><Text style={styles.bannerText}>{t('games.racing.hud.drift', { points: formatNumber(f.combo) })}</Text></View>;
  else if (f.kind) {
    const text =
      f.kind === 'checkpoint'
        ? t('games.racing.hud.checkpoint', { index: f.value, total: f.checkpoints - 1 })
        : f.kind === 'lap'
          ? t('games.racing.hud.lastLap', { time: formatLapTime(f.lastLapMs) })
          : f.kind === 'drift'
            ? t('games.racing.hud.drift', { points: formatNumber(f.value) })
            : t('games.racing.hud.driftLost');
    content = <View style={styles.banner}><Text style={styles.bannerText}>{text}</Text></View>;
  }
  if (!content) return null;
  return (
    <View style={[styles.center, { top }]} pointerEvents="none">
      {content}
    </View>
  );
});
