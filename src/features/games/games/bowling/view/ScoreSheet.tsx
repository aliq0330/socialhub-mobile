import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme, withAlpha } from '@/core/theme';
import { Text } from '@/shared/components';

import type { RoomSnapshot } from '../../../engine/types';
import { personName } from '../../../labels';
import type { View as Match } from '../engine/engine';
import { isSpare, isStrike, mark, points, totals } from '../engine/score';

export const SHOES = ['#2BE0F5', '#FF5FA8', '#FFD04A', '#5CF0A8', '#B48CFF', '#FF8A4A'] as const; // i18n-ignore: colours

/** One row of the hall's score sheet: small boxes for the balls, the running total below. `live` marks the frame that is played. */
export function SheetRow({ frames, color, live, compact }: { frames: readonly (readonly number[])[]; color: string; live: number; compact?: boolean }) {
  const { colors } = useTheme();
  const sum = totals(frames);
  const small = frames.length > 5 || compact;
  return (
    <View style={{ flexDirection: 'row', gap: small ? 2 : 4 }}>
      {frames.map((f, i) => {
        const last = i === frames.length - 1;
        const hot = isStrike(f) || isSpare(f);
        return (
          <View key={i} style={{ flex: last ? 1.4 : 1, borderRadius: 7, borderWidth: 1.5, borderColor: i === live ? color : colors.border, backgroundColor: hot ? withAlpha(color, 0.18) : withAlpha(colors.background, 0.55), alignItems: 'center', paddingVertical: 2 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: small ? 1 : 4, minHeight: 18 }}>
              {Array.from({ length: last ? 3 : 2 }, (_, k) => { const m = mark(f, k, last); return <Text key={k} variant="captionStrong" maxFontSizeMultiplier={1.1} style={{ width: small ? 11 : 14, textAlign: 'center', fontSize: small ? 11 : 13, color: m === 'X' || m === '/' ? color : colors.text }}>{m}</Text>; })}
            </View>
            <Text variant="bodyStrong" maxFontSizeMultiplier={1.1} style={{ fontSize: small ? 12 : 16, lineHeight: small ? 16 : 20, fontVariant: ['tabular-nums'] }}>{sum[i] ?? (f.length > 0 && !hot ? '' : ' ')}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function ScoreSheet({ v, name, wide = false }: { v: Match; name: (id: string) => string; /** Two columns: a low picture. */ wide?: boolean }) {
  const { colors, radius } = useTheme();
  const rows = v.players.slice().sort((a, b) => points(v.sheet[b]!) - points(v.sheet[a]!));
  return (
    <View style={{ ...(wide && rows.length > 2 ? { flexDirection: 'row' as const, flexWrap: 'wrap' as const, columnGap: 16 } : null), padding: 12, gap: 9, borderRadius: radius.lg, backgroundColor: withAlpha(colors.surface, 0.96), borderWidth: 1.5, borderColor: colors.border }}>
      {rows.map((p) => {
        const color = SHOES[v.players.indexOf(p)]!;
        return (
          <View key={p} style={{ gap: 3, ...(wide && rows.length > 2 ? { flexBasis: '45%' as const, flexGrow: 1 } : null) }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: color }} />
              <Text variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>{name(p)}</Text>
              <Text variant="heading" style={{ color, fontVariant: ['tabular-nums'] }}>{points(v.sheet[p]!)}</Text>
            </View>
            <SheetRow frames={v.sheet[p]!} color={color} live={v.phase === 'done' ? -1 : v.index} compact={rows.length > 3} />
          </View>
        );
      })}
    </View>
  );
}

export function BowlingResults({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const session = snapshot.session;
  const v = session?.view as Match | null | undefined;
  if (!session || !v?.sheet) return null;
  const name = (id: string) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)));
  const top = v.players.reduce((a, p) => (v.best[p]! > v.best[a]! ? p : a), v.players[0]!);
  return (
    <View style={{ gap: 8 }}>
      <ScoreSheet v={v} name={name} />
      {v.best[top]! >= 2 ? <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{t('arcade.bowling.streak', { name: name(top), n: v.best[top]! })}</Text> : null}
    </View>
  );
}
