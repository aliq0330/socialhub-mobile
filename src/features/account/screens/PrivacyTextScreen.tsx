import { useT } from '@/core/i18n';

import { LegalText } from '../components/LegalText';

/** The parts of the text, in reading order. Each is a heading and a paragraph in the translation files. */
const PARTS = ['account', 'profile', 'social', 'messages', 'places', 'games', 'safety', 'usage', 'bugs', 'where', 'deletion', 'choices'] as const;

/** What the app keeps and why, in plain words. It describes the database as it is; keep it in step with the migrations. */
export function PrivacyTextScreen() {
  const t = useT();
  return <LegalText intro={t('legal.privacy.intro')} parts={PARTS.map((id) => ({ id, title: t(`legal.privacy.${id}.title`), text: t(`legal.privacy.${id}.text`) }))} />;
}
