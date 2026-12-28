import { useState } from 'react';

import { useT } from '@/core/i18n';
import { useWorldContext } from '@/features/world';

import type { MyHome } from './useHomeSession';
import { useVisit } from './useVisit';

/** Goes into my own home. One walks through what is saved, so the last changes go first. */
export function useEnterHome({ session }: Pick<MyHome, 'session'>): { enter: () => Promise<void>; busy: boolean; problem: string | null } {
  const t = useT();
  const { me } = useWorldContext();
  const { visit, busy, problem } = useVisit();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const enter = async () => {
    if (saving || busy) return;
    setFailed(null);
    setSaving(true);
    const saved = await session.save();
    setSaving(false);
    if (!saved) return setFailed(session.get().problem ?? t('homes.save.failed'));
    await visit(me.userId);
  };
  return { enter, busy: saving || busy !== null, problem: failed ?? problem };
}
