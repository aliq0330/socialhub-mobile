import { Card, Screen, Text } from '@/shared/components';

/** A text to be read before or after signing in: one card per subject. */
export function LegalText({ intro, parts }: { intro: string; parts: readonly { id: string; title: string; text: string }[] }) {
  return (
    <Screen gap={12}>
      <Text variant="caption" tone="secondary" style={{ fontSize: 13, lineHeight: 20 }}>
        {intro}
      </Text>
      {parts.map((part) => (
        <Card key={part.id}>
          <Text variant="bodyStrong" accessibilityRole="header">
            {part.title}
          </Text>
          <Text variant="caption" tone="secondary" style={{ fontSize: 13, lineHeight: 20, marginTop: 4 }}>
            {part.text}
          </Text>
        </Card>
      ))}
    </Screen>
  );
}
