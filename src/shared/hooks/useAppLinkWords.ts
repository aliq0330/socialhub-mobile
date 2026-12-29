import { useMemo } from 'react';

import { useT } from '@/core/i18n';

import { splitAppLinks, type AppLinkKind } from '../utils/appLinks';

/** What a link into the app is called, and a text with every such link named instead of written out. */
export function useAppLinkWords(): { name(kind: AppLinkKind): string; words(text: string): string } {
  const t = useT();
  return useMemo(() => {
    const name = (kind: AppLinkKind): string => {
      switch (kind) {
        case 'room': return t('common.appLink.room');
        case 'post': return t('common.appLink.post');
        case 'event': return t('common.appLink.event');
        case 'game': return t('common.appLink.game');
        case 'person': return t('common.appLink.person');
        case 'group': return t('common.appLink.group');
        case 'community': return t('common.appLink.community');
        default: return t('common.appLink.app');
      }
    };
    return { name, words: (text) => splitAppLinks(text).map((p) => (p.link ? name(p.link.kind) : p.text)).join('') };
  }, [t]);
}
