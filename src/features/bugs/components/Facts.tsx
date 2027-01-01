import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Text } from '@/shared/components';

import type { BugInfo } from '../engine/types';
import { useFacts } from './useFacts';

/** Everything the phone said, group by group: on the sender's page "what is sent" and on the staff's page. */
export function Facts({ info }: { info: BugInfo }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const { groups, steps } = useFacts();
  const card = { borderRadius: radius.lg, backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 6 } as const;
  const happened = steps(info);
  return (
    <View style={{ gap: 12 }}>
      {groups(info).map((g) => (
        <View key={g.title} style={{ gap: 6 }}>
          <Text variant="overline" accessibilityRole="header">{g.title}</Text>
          <View style={card}>
            {g.facts.map((f, i) => (
              <View key={f.label} style={{ flexDirection: 'row', gap: 12, paddingVertical: 9, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}>
                <Text variant="caption" tone="secondary" style={{ flex: 1 }}>{f.label}</Text>
                <Text variant="caption" style={{ flexShrink: 1, maxWidth: '62%', textAlign: 'right', fontWeight: '700', color: f.bad ? colors.warning : colors.text }}>{f.value}</Text>
              </View>
            ))}
          </View>
        </View>
      ))}
      {happened.length > 0 ? (
        <View style={{ gap: 6 }}>
          <Text variant="overline" accessibilityRole="header">{t('bugs.facts.steps')}</Text>
          <View style={card}>
            {happened.map((s, i) => (
              <View key={`${s.at}${i}`} style={{ flexDirection: 'row', gap: 12, paddingVertical: 7 }}>
                <Text variant="caption" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>{s.at}</Text>
                <Text variant="caption" style={{ flex: 1, color: s.bad ? colors.warning : colors.text }}>{s.text}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}
