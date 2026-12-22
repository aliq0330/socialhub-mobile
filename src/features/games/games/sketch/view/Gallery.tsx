import { ScrollView, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Icon, SectionHeader, Text } from '@/shared/components';

import type { RoomSnapshot } from '../../../engine/types';
import { personName } from '../../../labels';
import type { View as Match } from '../engine/engine';
import { sheetOf } from './sheets';
import { Paper } from './Paper';

/** The exhibition: every drawing this phone has seen in the match, with its word and its painter. */
export function Gallery({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const session = snapshot.session;
  const v = session?.view as Match | null | undefined;
  if (!session || !v?.history) return null;
  const shown = v.history.map((h, i) => ({ h, ink: sheetOf(session.id, i + 1) })).filter((x) => x.ink !== null);
  if (shown.length === 0) return null;
  return (
    <View style={{ gap: 10 }}>
      <SectionHeader flush title={t('arcade.sketch.gallery')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 4 }}>
        {shown.map(({ h, ink }, i) => (
          <View key={i} style={{ width: 176, padding: 8, gap: 6, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border, transform: [{ rotate: i % 2 ? '1.2deg' : '-1.2deg' }] }}>
            <View style={{ borderRadius: radius.sm, overflow: 'hidden', borderWidth: 1, borderColor: colors.border }}><Paper ink={ink!} kind="white" size={157} /></View>
            <Text variant="heading" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{h.word}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text variant="caption" tone="secondary" numberOfLines={1} style={{ flex: 1 }}>{h.by === me ? t('games.results.you') : personName(session.players.find((p) => p.id === h.by))}</Text>
              {h.likes > 0 ? <><Icon name="heart" size={14} color={colors.danger} filled /><Text variant="captionStrong">{h.likes}</Text></> : null}
            </View>
          </View>
        ))}
      </ScrollView>
      {v.players.some((p) => p.startsWith('bot-')) ? <Text variant="caption" tone="secondary">{t('arcade.sketch.credit')}</Text> : null}
    </View>
  );
}
