import { ScrollView, View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Avatar, Icon, Text } from '@/shared/components';

import { personName } from '../../labels';
import { useChatSheets } from '../hooks/useChatGames';

/** İsim Şehir: everybody's words side by side, with what each came to. */
export function SheetsTable({ messageId, me, height }: { messageId: string; me: string | null; height: number }) {
  const t = useT();
  const { colors } = useTheme();
  const q = useChatSheets(messageId, true);
  const d = q.data;
  if (!d) return null;
  const wide = d.players.length > 2 ? 104 : undefined;
  return (
    <ScrollView style={{ maxHeight: height }} showsVerticalScrollIndicator={false}>
      <ScrollView horizontal={wide !== undefined} contentContainerStyle={wide === undefined ? { flexGrow: 1, width: '100%' } : null} showsHorizontalScrollIndicator={false}>
        <View style={wide === undefined ? { flex: 1 } : null}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 6 }}>
            <Text variant="heading" style={{ width: 62, color: colors.primaryInk }}>{d.letter}</Text>
            {d.players.map((p) => (
              <View key={p.id} style={[{ flexDirection: 'row', alignItems: 'center', gap: 5 }, wide ? { width: wide } : { flex: 1 }]}>
                <Avatar name={personName(p.person) || '?'} userId={p.id} uri={p.person?.avatarUrl} size={22} snug />
                <Text variant="captionStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{p.id === me ? t('games.results.you') : personName(p.person)}</Text>
              </View>
            ))}
          </View>
          {d.columns.map((c, i) => (
            <View key={c} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34, borderTopWidth: 1, borderColor: colors.border }}>
              <Text variant="caption" tone="secondary" numberOfLines={1} adjustsFontSizeToFit style={{ width: 62 }}>{t(`arcade.categories.column_${c as 'name' | 'city' | 'animal' | 'plant' | 'thing'}`)}</Text>
              {d.players.map((p) => {
                const w = p.words[i];
                const good = (w?.points ?? 0) > 0;
                return (
                  <View key={p.id} style={[{ flexDirection: 'row', alignItems: 'center', gap: 5 }, wide ? { width: wide } : { flex: 1, minWidth: 0 }]}>
                    <Text variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ flexShrink: 1, fontSize: 14, lineHeight: 19, color: good ? colors.text : colors.textMuted, textDecorationLine: w?.word && !good ? 'line-through' : 'none' }}>{w?.word || '—'}</Text>
                    {good ? <Text variant="captionStrong" tone={w!.known ? 'success' : 'secondary'} style={{ fontSize: 11, fontVariant: ['tabular-nums'] }}>{`+${formatNumber(w!.points)}`}</Text> : null}
                    {good && !w!.known ? <Icon name="help-circle-outline" size={13} color={colors.textSecondary} /> : null}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
      <Text variant="caption" tone="secondary" style={{ paddingTop: 6 }}>{t('games.inChat.sheetsNote')}</Text>
    </ScrollView>
  );
}
