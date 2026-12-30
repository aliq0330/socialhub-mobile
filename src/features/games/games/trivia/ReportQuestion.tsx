import { useState } from 'react';

import { useT } from '@/core/i18n';
import { Button } from '@/shared/components';

import { reportQuestion } from '../../services/questionReports';

/** Under the answer of a question: tells the staff that something is wrong with it. */
export function ReportQuestion({ question }: { question: string }) {
  const t = useT();
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'failed'>('idle');
  const send = async () => {
    setState('busy');
    try { await reportQuestion(question); setState('sent'); } catch { setState('failed'); }
  };
  return <Button compact variant="ghost" icon={state === 'sent' ? 'check' : 'flag'} label={t(state === 'sent' ? 'games.reports.sent' : state === 'failed' ? 'games.reports.failed' : 'games.reports.wrong')} disabled={state === 'sent'} loading={state === 'busy'} onPress={() => void send()} />;
}
