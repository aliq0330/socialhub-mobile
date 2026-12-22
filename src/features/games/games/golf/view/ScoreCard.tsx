import { ScrollView, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme, withAlpha } from '@/core/theme';
import { Text } from '@/shared/components';

import type { RoomSnapshot } from '../../../engine/types';
import { personName } from '../../../labels';
import { LIMIT, parOf, type View as Match } from '../engine/engine';

const CELL = 34;

/** The card of the round: holes across, players down, better than par in a ring, a ball that never went in as a dash. */
export function ScoreCard({ v, name, colors: inks }: { v: Match; name: (id: string) => string; colors: readonly string[] }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const total = (p: string) => v.card[p]!.reduce((a, n) => a + n, 0);
  const played = Math.max(0, ...v.players.map((p) => v.card[p]!.length));
  const par = v.course.slice(0, played).reduce((a, id) => a + parOf(id), 0);
  const rows = v.players.slice().sort((a, b) => total(a) - total(b));
  const cell = (text: string, k: string, strong = false, ring: string | null = null) => (
    <View key={k} style={{ width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ minWidth: 26, height: 26, borderRadius: 13, borderWidth: ring ? 2 : 0, borderColor: ring ?? 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        <Text variant={strong ? 'bodyStrong' : 'caption'} tone={strong ? undefined : 'secondary'} style={{ fontVariant: ['tabular-nums'] }}>{text}</Text>
      </View>
    </View>
  );
  const signed = (d: number) => (d === 0 ? '0' : d > 0 ? `+${d}` : `−${-d}`);
  return (
    <View style={{ flexDirection: 'row', borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border, padding: 10 }}>
      <View style={{ flex: 1, minWidth: 74 }}>
        <View style={{ height: CELL, justifyContent: 'center' }}><Text variant="captionStrong" tone="secondary">{t('arcade.golf.hole')}</Text></View>
        <View style={{ height: CELL, justifyContent: 'center' }}><Text variant="captionStrong" tone="secondary">{t('arcade.golf.parWord')}</Text></View>
        {rows.map((p) => (
          <View key={p} style={{ height: CELL, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: inks[v.players.indexOf(p)] }} />
            <Text variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>{name(p)}</Text>
          </View>
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, maxWidth: CELL * 6 }}>
        <View>
          <View style={{ flexDirection: 'row' }}>{v.course.map((id, i) => cell(String(i + 1), id))}</View>
          <View style={{ flexDirection: 'row' }}>{v.course.map((id) => cell(String(parOf(id)), id))}</View>
          {rows.map((p) => (
            <View key={p} style={{ flexDirection: 'row' }}>
              {v.course.map((id, i) => { const n = v.card[p]![i]; return cell(n === undefined ? '·' : n > LIMIT ? '–' : String(n), id, n !== undefined, n !== undefined && n < parOf(id) ? colors.success : n !== undefined && n > parOf(id) + 1 ? withAlpha(colors.danger, 0.7) : null); })}
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={{ width: 54, alignItems: 'flex-end' }}>
        <View style={{ height: CELL, justifyContent: 'center' }}><Text variant="captionStrong" tone="secondary">{t('arcade.golf.total')}</Text></View>
        <View style={{ height: CELL, justifyContent: 'center' }}><Text variant="captionStrong" tone="secondary">{par}</Text></View>
        {rows.map((p) => <View key={p} style={{ height: CELL, justifyContent: 'center' }}><Text variant="bodyStrong" style={{ fontVariant: ['tabular-nums'] }}>{total(p)} <Text variant="caption" tone="secondary">{signed(total(p) - par)}</Text></Text></View>)}
      </View>
    </View>
  );
}

export const BALL_INKS = ['#FFFFFF', '#F0484F', '#3B8BEB', '#FFC928', '#B45CF0', '#FF8A3D', '#2FBF8F', '#FF7FB5'] as const; // i18n-ignore: colours

/** The same card above the results of the match. */
export function GolfResults({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const session = snapshot.session;
  const v = session?.view as Match | null | undefined;
  if (!session || !v?.card) return null;
  return <ScoreCard v={v} colors={BALL_INKS} name={(id) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)))} />;
}
