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
  t('okey.emote.clap'), t('okey.emote.laugh'), t('okey.emote.wow'), t('okey.emote.sad'), t('okey.emote.angry'), t('okey.emote.thumb'), t('okey.emote.fire'), t('okey.emote.gg'),
];
