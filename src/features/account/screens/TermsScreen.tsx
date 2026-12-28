import { useT } from '@/core/i18n';

import { LegalText } from '../components/LegalText';

const PARTS = ['agreement', 'age', 'account', 'conduct', 'content', 'fairPlay', 'coins', 'weddings', 'safety', 'service', 'ending', 'changes'] as const;

/** The rules a person accepts at sign-up. */
export function TermsScreen() {
  const t = useT();
  return <LegalText intro={t('legal.terms.intro')} parts={PARTS.map((id) => ({ id, title: t(`legal.terms.${id}.title`), text: t(`legal.terms.${id}.text`) }))} />;
}
