import { createContext, useContext, type ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme, withAlpha } from '@/core/theme';
import { Avatar, Icon, Text } from '@/shared/components';

import type { Person } from '../../engine/types';
import { personName } from '../../labels';
import { TimeRing } from '../TimeRing';

/** Set by `CardStage` when the full plates would lie over each other. */
export const SmallTags = createContext(false);

/** Somebody at a 3D card table: a small glass plate with the face, the name and what counts now. */
export function ChairTag({ person, name, line, active, out, badge, ring, clock, mark }: {
  person: Person | undefined; name: string; line: string; active: boolean; out?: boolean; badge?: string; ring?: string;
  clock?: { deadline: string | null; offset: number; total: number }; /** Something said, over the plate. */ mark?: ReactNode;
}) {
  const { colors } = useTheme();
  const small = useContext(SmallTags);
  const tint = ring ?? colors.primary;
  return (
    <View style={{ alignItems: 'center', maxWidth: '100%', opacity: out ? 0.5 : 1 }} pointerEvents="none" accessible accessibilityLabel={`${name}, ${line}${badge ? `, ${badge}` : ''}`} accessibilityState={{ selected: active }}>
      {mark ? <View style={{ position: 'absolute', bottom: '100%', marginBottom: 4, width: 170, alignItems: 'center' }}>{mark}</View> : null}
      <View style={{
        flexDirection: small ? 'column' : 'row', alignItems: 'center', gap: small ? 0 : 7, padding: small ? 3 : 4, paddingRight: small ? 3 : 11, minWidth: small ? 58 : undefined, borderRadius: small ? 16 : 24, borderWidth: 1.5, maxWidth: '100%', borderColor: active ? tint : withAlpha(colors.text, 0.16),
        backgroundColor: withAlpha(active ? colors.surfaceRaised : colors.surface, 0.92), ...(active ? { shadowColor: tint, shadowOpacity: 0.9, shadowRadius: 9, shadowOffset: { width: 0, height: 0 } } : null),
      }}
      >
        <View style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center' }}>
          {person ? <Avatar name={personName(person)} uri={person.avatarUrl} userId={person.id} size={32} snug /> : (
            <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}><Icon name="hardware-chip-outline" size={18} color={colors.textMuted} /></View>
          )}
          {active && clock?.deadline ? <View style={{ position: 'absolute' }}><TimeRing deadline={clock.deadline} offset={clock.offset} total={clock.total} size={40} bare /></View> : null}
          {badge ? <View style={{ position: 'absolute', left: -7, bottom: -5, minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: tint }}><Text variant="captionStrong" style={{ fontSize: 11, lineHeight: 15, color: colors.onPrimary }}>{badge}</Text></View> : null}
        </View>
        <View style={{ flexShrink: 1, minWidth: 0 }}>
          <Text variant="captionStrong" numberOfLines={1} style={{ fontSize: small ? 10.5 : 12, lineHeight: small ? 13 : 15 }}>{name}</Text>
          {small ? null : <Text variant="caption" tone="secondary" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14 }}>{line}</Text>}
        </View>
      </View>
    </View>
  );
}
