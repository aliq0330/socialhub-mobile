import type { ReactNode } from 'react';
import { View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { displayText, useStyles, useTheme, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';

import { formatLapTime } from '../engine/best';
import { Minimap } from './Minimap';
import type { RacingHudFrame } from './RacingStage';

const createStyles = (t: Theme) => ({
  pill: { alignItems: 'center' as const, paddingHorizontal: t.spacing.md, paddingVertical: t.spacing.xs, borderRadius: t.radius.lg, borderBottomWidth: 4, borderBottomColor: t.colors.primary, backgroundColor: t.colors.overlay, gap: 1 },
  light: { color: t.colors.onAccent },
  big: { color: t.colors.onAccent, fontSize: 26, lineHeight: 30, ...displayText(t), fontVariant: ['tabular-nums' as const] },
  time: { color: t.colors.onAccent, fontSize: 18, lineHeight: 22, ...displayText(t), fontVariant: ['tabular-nums' as const] },
  center: { position: 'absolute' as const, left: 0, right: 0, alignItems: 'center' as const },
  count: { color: t.colors.onAccent, fontSize: 96, lineHeight: 104, ...displayText(t) },
  go: { color: t.colors.primary, fontSize: 72, lineHeight: 80, ...displayText(t) },
  banner: { paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.sm, borderRadius: t.radius.pill, backgroundColor: t.colors.overlay },
  bannerText: { color: t.colors.warning, fontSize: 22, lineHeight: 26, ...displayText(t), letterSpacing: 1 },
  danger: { color: t.colors.danger, fontSize: 26, lineHeight: 30, ...displayText(t), letterSpacing: 2 },
  map: { borderRadius: t.radius.md, backgroundColor: t.colors.overlay, padding: 2 },
  speedo: { alignItems: 'center' as const, paddingHorizontal: t.spacing.md, paddingVertical: t.spacing.xs, borderRadius: t.radius.lg, borderBottomWidth: 4, borderBottomColor: t.colors.primary, backgroundColor: t.colors.overlay, minWidth: 116 },
  kmh: { color: t.colors.onAccent, fontSize: 40, lineHeight: 44, ...displayText(t), fontVariant: ['tabular-nums' as const] },
  bar: { width: 100, height: 8, borderRadius: 4, backgroundColor: t.colors.border, overflow: 'hidden' as const, marginTop: 4 },
  fill: { height: 8, borderRadius: 4 },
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

/** Top-centre race info. */
export function HudTop({ frame }: { frame: RacingHudFrame }) {
  const t = useT();
  const styles = useStyles(createStyles);
  return (
    <View style={styles.pill} pointerEvents="none">
      <Text variant="caption" style={styles.light}>{t('games.racing.hud.lap', { lap: frame.lap, laps: frame.laps })}</Text>
      <Text style={styles.big}>{t('games.racing.hud.position', { position: frame.position, total: frame.total })}</Text>
      <Text style={styles.time}>{formatLapTime(frame.time * 1000)}</Text>
      {frame.bestLapMs !== null ? <Text variant="caption" style={styles.light}>{t('games.racing.hud.bestLap', { time: formatLapTime(frame.bestLapMs) })}</Text> : null}
    </View>
  );
}

export function HudMap({ frame, trackId, size }: { frame: RacingHudFrame; trackId: string; size: number }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.map} pointerEvents="none">
      <Minimap trackId={trackId} size={size} dots={frame.dots} />
    </View>
  );
}

/** Speedometer, nitro tank and drift score, centred above the pads. */
export function HudSpeed({ frame, showDrift }: { frame: RacingHudFrame; showDrift: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.speedo} pointerEvents="none">
      <Text style={styles.kmh}>{formatNumber(frame.kmh)}</Text>
      <Text variant="caption" style={styles.light}>{t('games.racing.hud.kmh')}</Text>
      <View style={styles.bar} accessibilityLabel={t('games.racing.hud.nitro')}>
        <View style={[styles.fill, { width: `${Math.round(frame.nitro * 100)}%`, backgroundColor: frame.nitroOn ? colors.warning : colors.info }]} />
      </View>
      {showDrift ? <Text variant="caption" style={styles.light}>{t('games.racing.hud.score', { points: formatNumber(frame.driftScore) })}</Text> : null}
    </View>
  );
}

/** Countdown, GO!, wrong way, drift points and checkpoint / lap flashes in the middle of the screen. */
export function HudCenter({ frame, top, now }: { frame: RacingHudFrame; top: number; now: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  let content: ReactNode = null;
  if (frame.phase === 'countdown' && frame.countdown > 0) content = <Text style={styles.count}>{formatNumber(frame.countdown)}</Text>;
  else if (frame.phase === 'racing' && frame.time < 0.9) content = <Text style={styles.go}>{t('games.racing.hud.go')}</Text>;
  else if (frame.wrongWay) content = <View style={styles.banner}><Text style={styles.danger}>{t('games.racing.hud.wrongWay')}</Text></View>;
  else if (frame.drifting && frame.driftCombo > 0) content = <View style={styles.banner}><Text style={styles.bannerText}>{t('games.racing.hud.drift', { points: formatNumber(frame.driftCombo) })}</Text></View>;
  else if (frame.flash && now - frame.flash.at < 1600) {
    const f = frame.flash;
    const text =
      f.kind === 'checkpoint'
        ? t('games.racing.hud.checkpoint', { index: f.value, total: frame.checkpoints - 1 })
        : f.kind === 'lap'
          ? t('games.racing.hud.lastLap', { time: formatLapTime(frame.lastLapMs) })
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
}
