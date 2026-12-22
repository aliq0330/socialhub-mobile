import { useT } from '@/core/i18n';
import { Card, Screen, Text } from '@/shared/components';

/** The parts of the text, in reading order. Each is a heading and a paragraph in the translation files. */
const PARTS = ['account', 'profile', 'social', 'messages', 'places', 'games', 'safety', 'usage', 'where', 'deletion', 'choices'] as const;

/** What the app keeps and why, in plain words. It describes the database as it is; keep it in step with the migrations. */
export function PrivacyTextScreen() {
  const t = useT();
  return (
    <Screen gap={12}>
      <Text variant="caption" tone="secondary" style={{ fontSize: 13, lineHeight: 20 }}>
        {t('settings.privacyText.intro')}
      </Text>
      {PARTS.map((part) => (
        <Card key={part}>
          <Text variant="bodyStrong" accessibilityRole="header">
            {t(`settings.privacyText.${part}.title`)}
          </Text>
          <Text variant="caption" tone="secondary" style={{ fontSize: 13, lineHeight: 20, marginTop: 4 }}>
            {t(`settings.privacyText.${part}.text`)}
          </Text>
        </Card>
      ))}
    </Screen>
  );
}
