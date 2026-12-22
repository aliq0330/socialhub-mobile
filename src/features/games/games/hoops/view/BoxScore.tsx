import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Text } from '@/shared/components';

import type { RoomSnapshot } from '../../../engine/types';
import { personName } from '../../../labels';
import type { View as Match } from '../engine/engine';

export const JERSEYS = ['#FF7A2E', '#3FB8FF', '#5FE08C', '#FFC93A', '#FF6FB5', '#B48CFF', '#F4F1EA', '#FF6B6B'] as const; // i18n-ignore: colours

/** The box score: points of every rack, hits out of throws and the longest streak. */
export function BoxScore({ v, name }: { v: Match; name: (id: string) => string }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const rows = v.players.slice().sort((a, b) => v.points[b]! - v.points[a]!);
  const cell = (text: string, w: number, strong = false, k = text) => <View key={k} style={{ width: w, alignItems: 'center' }}><Text variant={strong ? 'bodyStrong' : 'caption'} tone={strong ? undefined : 'secondary'} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontVariant: ['tabular-nums'] }}>{text}</Text></View>;
  const slim = v.racks > 5 ? 22 : 26;
  return (
    <View style={{ padding: 12, gap: 8, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }} />
        {Array.from({ length: v.racks }, (_, i) => cell(String(i + 1), slim))}
        {cell(t('arcade.hoops.hits'), 52)}{cell(t('arcade.hoops.total'), 48)}
      </View>
      {rows.map((p) => (
        <View key={p} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: JERSEYS[v.players.indexOf(p)] }} />
            <Text variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>{name(p)}</Text>
          </View>
          {Array.from({ length: v.racks }, (_, i) => cell(v.card[p]![i] === undefined ? '·' : String(v.card[p]![i]), slim, false, `r${i}`))}
          {cell(`${v.made[p]}/${v.thrown[p]}`, 52, false, 'h')}
          <View style={{ width: 48, alignItems: 'center' }}><Text variant="heading" style={{ fontVariant: ['tabular-nums'], color: colors.primary }}>{v.points[p]}</Text></View>
        </View>
      ))}
    </View>
  );
}

export function HoopsResults({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const session = snapshot.session;
  const v = session?.view as Match | null | undefined;
  if (!session || !v?.card) return null;
  const top = v.players.reduce((a, p) => (v.best[p]! > v.best[a]! ? p : a), v.players[0]!);
  const name = (id: string) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)));
  return (
    <View style={{ gap: 8 }}>
      <BoxScore v={v} name={name} />
      {v.best[top]! >= 3 ? <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{t('arcade.hoops.streak', { name: name(top), n: v.best[top]! })}</Text> : null}
    </View>
  );
}
