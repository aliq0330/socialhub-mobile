import { useMemo, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { useT } from '@/core/i18n';
import { useWorn } from '@/features/rewards';
import type { EconomyItem } from '@/features/rewards/public';
import { ListRow, Sheet } from '@/shared/components';

import { SkinArt } from './SkinArt';
import { countersOf, valueOf } from './shelf';
import { Studio } from './Studio';
import { WearShelf, wornHere } from './WearShelf';

/** What of these things is mine and can be put on right here. */
export const wearables = (items: readonly EconomyItem[] | undefined): EconomyItem[] => (items ?? []).filter((i) => i.owned && wornHere(i.slot));

/** "My look" before a match: one strip per place something of mine fits; a tap puts it on. `mine` = `wearables(…)`. */
export function LookSheet({ gameId, mine, visible, onClose }: { gameId: string; mine: readonly EconomyItem[]; visible: boolean; onClose: () => void }) {
  const t = useT();
  const { width } = useWindowDimensions();
  const counters = useMemo(() => countersOf(gameId, mine), [gameId, mine]);
  return (
    <Sheet scroll visible={visible} title={t('gameShop.bag.look')} onClose={onClose}>
      <View style={{ gap: 18, paddingBottom: 16 }}>
        {counters.map((s) => <WearShelf key={s} strip gameId={gameId} slot={s} items={mine} width={Math.min(width, 560) - 40} />)}
      </View>
    </Sheet>
  );
}

/** The row that opens it, with up to three things I wear now. Only for who owns something to wear here. */
export function MyLook({ gameId, mine }: { gameId: string; mine: readonly EconomyItem[] }) {
  const t = useT();
  const worn = useWorn(gameId);
  const [open, setOpen] = useState(false);
  const on = mine.filter((i) => worn[i.slot] === valueOf(i));
  return (
    <>
      <ListRow
        icon="shirt"
        title={t('gameShop.bag.look')}
        subtitle={t('gameShop.bag.lookLine')}
        trailing={on.length > 0 ? <View style={{ flexDirection: 'row', gap: 4 }}>{on.slice(0, 3).map((i) => <Studio key={i.id} rarity={i.rarity} width={38} height={30} radius={8}><SkinArt gameId={gameId} slot={i.slot} value={valueOf(i)} rarity={i.rarity} width={34} /></Studio>)}</View> : undefined}
        onPress={() => setOpen(true)}
      />
      <LookSheet gameId={gameId} mine={mine} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}
