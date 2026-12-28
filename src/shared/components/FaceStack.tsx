import { View } from 'react-native';

import { useTheme } from '@/core/theme';

import type { FaceSex } from '@/core/faces';

import { Avatar } from './Avatar';

export interface FaceStackPerson {
  id?: string | null;
  name: string;
  uri?: string | null;
  sex?: FaceSex | null;
  tone?: number;
}

/** Overlapping round faces (who is in a room, who is coming). */
export function FaceStack({ people, size = 32, max = 4 }: { people: ReadonlyArray<FaceStackPerson>; size?: number; max?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row' }}>
      {people.slice(0, max).map((p, i) => (
        <View key={p.id ?? `${p.name}-${i}`} style={{ marginLeft: i === 0 ? 0 : -8, borderRadius: (size + 4) / 2, borderWidth: 2, borderColor: colors.background }}>
          <Avatar name={p.name} userId={p.id} uri={p.uri} sex={p.sex} tone={p.tone} size={size} snug />
        </View>
      ))}
    </View>
  );
}
