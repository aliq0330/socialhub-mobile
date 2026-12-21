import { router } from 'expo-router';
import { useMemo } from 'react';

import { ROUTES } from '@/core/config';
import { useTheme } from '@/core/theme';
import { Text, type TextProps } from '@/shared/components';

import { parseRichText } from '../domain/text';

/** A post or comment text: `#tags` open the tag page, `@names` open that person's profile. */
export function RichText({ text, variant = 'body', numberOfLines, tone, style }: { text: string; variant?: TextProps['variant']; numberOfLines?: number; tone?: TextProps['tone']; style?: TextProps['style'] }) {
  const { colors } = useTheme();
  const segments = useMemo(() => parseRichText(text), [text]);
  return (
    <Text variant={variant} tone={tone} numberOfLines={numberOfLines} style={style}>
      {segments.map((s, i) =>
        s.kind === 'text' ? (
          s.text
        ) : (
          <Text
            key={i}
            variant={variant}
            accessibilityRole="link"
            style={[style, { color: colors.primaryInk, fontWeight: '700' }]}
            onPress={() => router.push(s.kind === 'tag' ? ROUTES.tag(s.tag) : ROUTES.user(s.username))}
          >
            {s.text}
          </Text>
        ),
      )}
    </Text>
  );
}
