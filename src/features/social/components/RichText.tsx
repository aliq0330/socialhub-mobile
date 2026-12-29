import { router } from 'expo-router';
import { useMemo } from 'react';

import { ROUTES } from '@/core/config';
import { useTheme } from '@/core/theme';
import { AppLinkText, Text, type TextProps } from '@/shared/components';
import { useAppLinkWords } from '@/shared/hooks';
import { splitAppLinks, type AppLink } from '@/shared/utils';

import { parseRichText, type TextSegment } from '../domain/text';

/** A post or comment text: `#tags` open the tag page, `@names` open that person's profile, a link into the app is shown by its name. */
export function RichText({ text, variant = 'body', numberOfLines, tone, style }: { text: string; variant?: TextProps['variant']; numberOfLines?: number; tone?: TextProps['tone']; style?: TextProps['style'] }) {
  const { colors } = useTheme();
  const { name } = useAppLinkWords();
  const segments = useMemo(() => splitAppLinks(text).flatMap((p): (TextSegment | { kind: 'app'; link: AppLink })[] => (p.link ? [{ kind: 'app', link: p.link }] : parseRichText(p.text))), [text]);
  return (
    <Text variant={variant} tone={tone} numberOfLines={numberOfLines} style={style}>
      {segments.map((s, i) =>
        s.kind === 'app' ? (
          <AppLinkText key={i} link={s.link} variant={variant} style={[style, { color: colors.primaryInk, fontWeight: '700' }]}>{name(s.link.kind)}</AppLinkText>
        ) : s.kind === 'text' ? (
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
