import type { useT } from '@/core/i18n';
import type { TableSeat } from './client/table.ts';

import type { View } from './engine/engine';

/** The four chairs as the table shows them. `away`: people whose line is gone, for whom the table server plays until they are back. */
export function tableSeats(v: View, away: readonly string[], who: (id: string) => { name: string; avatar: string | null }): TableSeat[] {
  return v.seats.map((id, i) => {
    const cpu = id.startsWith('cpu:');
    const gone = v.gone.includes(id);
    return { seat: i as TableSeat['seat'], userId: cpu ? null : id, ...who(id), isBot: cpu, computer: cpu || gone || v.asleep.includes(id) || away.includes(id), gone };
  });
}

/** What people say at an okey table with one tap. */
export const sentence = (t: ReturnType<typeof useT>): string[] => [
  t('okey.say.hello'), t('okey.say.luck'), t('okey.say.well'), t('okey.say.tea'), t('okey.say.rack'), t('okey.say.needed'),
  t('okey.say.okey'), t('okey.say.lucky'), t('okey.say.congrats'), t('okey.say.thanks'), t('okey.say.haha'), t('okey.say.game'),
];
