import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Spinner, Text } from '@/shared/components';

import { gameErrorText } from '../../services/errors';
import { Pop } from '../Pop';

import type { ArenaHud } from './useArena';

const createStyles = (t: Theme) => ({
  middle: { position: 'absolute' as const, left: 20, right: 20, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const },
  card: { maxWidth: 340, paddingHorizontal: 22, paddingVertical: 18, gap: 10, borderRadius: t.radius.xl, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.surface, 0.94), borderWidth: 1.5, borderColor: t.colors.border },
  chip: { minWidth: 66, height: 44, paddingHorizontal: 10, borderRadius: 14, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: withAlpha(t.colors.surfaceRaised, 0.9) },
  center: { textAlign: 'center' as const },
});

/** Time left as m:ss, or "golden goal". Red in the last ten seconds. */
export function ArenaClock({ hud }: { hud: Pick<ArenaHud, 'left'> }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const golden = hud.left === 0;
  const text = golden ? t('arcade.arena.golden') : `${Math.floor(hud.left / 60)}:${String(hud.left % 60).padStart(2, '0')}`;
  return (
    <View style={styles.chip} accessibilityRole="timer" accessibilityLabel={golden ? text : t('games.play.timeLeft', { count: hud.left })}>
      <Text variant={golden ? 'captionStrong' : 'heading'} style={{ color: golden ? colors.warning : hud.left <= 10 ? colors.danger : colors.text, fontVariant: ['tabular-nums'] }}>{text}</Text>
    </View>
  );
}

/** Before the match and when the line breaks: what everybody is waiting for. */
export function ArenaWait({ hud, other, motion }: { hud: Pick<ArenaHud, 'status' | 'count' | 'error' | 'waitUntil' | 'tries'>; other: string; motion: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [, tick] = useState(0);
  useEffect(() => {
    if (hud.waitUntil === null) return;
    const id = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(id);
  }, [hud.waitUntil]);
  if (hud.status === 'play' && hud.count > 0) {
    return <View style={styles.middle} pointerEvents="none"><Pop k={hud.count} still={!motion}><Text variant="display" style={{ fontSize: 120, lineHeight: 140, color: colors.primary }}>{hud.count}</Text></Pop></View>;
  }
  if (hud.status === 'play' || hud.status === 'over' || hud.status === 'closed') return null;
  const secs = hud.waitUntil === null ? null : Math.max(0, Math.ceil((hud.waitUntil - Date.now()) / 1000));
  const [title, line] = hud.error ? [gameErrorText(hud.error), null]
    : hud.status === 'gone' ? [t('arcade.arena.gone', { name: other }), secs === null ? null : t('arcade.arena.goneLine', { n: secs })]
    : hud.status === 'wait' ? [t('arcade.arena.wait', { name: other }), secs === null ? null : t('arcade.arena.waitLine', { n: secs })]
    : [t('arcade.arena.connect'), hud.tries > 1 ? t('arcade.arena.waking') : null];
  return (
    <View style={styles.middle} pointerEvents="none">
      <View style={styles.card} accessibilityLiveRegion="polite">
        {hud.error ? null : <Spinner />}
        <Text variant="heading" style={styles.center}>{title}</Text>
        {line ? <Text variant="body" tone="secondary" style={styles.center}>{line}</Text> : null}
      </View>
    </View>
  );
}

/** Two columns of numbers after the match. */
export function ArenaStats({ rows, names, colors: tint }: { rows: readonly { label: string; values: readonly [string, string] }[]; names: readonly [string, string]; colors: readonly [string, string] }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { maxWidth: undefined, alignSelf: 'stretch' }]}>
      <View style={{ flexDirection: 'row', alignSelf: 'stretch', gap: 8 }}>
        {names.map((n, i) => <Text key={i} variant="bodyStrong" numberOfLines={1} style={{ flex: 1, color: tint[i], textAlign: i === 0 ? 'left' : 'right' }}>{n}</Text>)}
      </View>
      {rows.map((r) => (
        <View key={r.label} style={{ flexDirection: 'row', alignSelf: 'stretch', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 }} accessible accessibilityLabel={`${r.label}: ${names[0]} ${r.values[0]}, ${names[1]} ${r.values[1]}`}>
          <Text variant="bodyStrong" style={{ flex: 1, fontVariant: ['tabular-nums'] }}>{r.values[0]}</Text>
          <Text variant="caption" tone="secondary" style={{ flex: 2, textAlign: 'center' }}>{r.label}</Text>
          <Text variant="bodyStrong" style={{ flex: 1, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{r.values[1]}</Text>
        </View>
      ))}
    </View>
  );
}
