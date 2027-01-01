import { router } from 'expo-router';
import { useMemo } from 'react';
import { Image, View } from 'react-native';

import { ART } from '@/core/art';
import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { readyMissions } from '@/features/rewards/public';
import { useEconomyLabels, useMissionList, useMissionsWaiting, useSyncWorn } from '@/features/rewards';
import { Badge, ListGroup, ListRow } from '@/shared/components';

import { GameThumb } from '../components/Covers';
import { useOffered } from '../hooks/offered';
import { SHOPS } from './catalog';
import { MyLook, wearables } from './MyLook';

const NONE: readonly { gameId: string; count: number }[] = [];

/**
 * The row into a game's store and, once I own something, the one to change my look; for pages before a match (game page, lobby, menus). It also reads what I wear in that game, so the skins
 * are ready when the match begins; it must never stand on a page that is drawn during a match (`useSyncWorn`).
 */
export function ShopEntry({ gameId, bare = false }: { gameId: string; bare?: boolean }) {
  const t = useT();
  const { colors } = useTheme();
  const q = useSyncWorn(gameId);
  const missions = useMissionList(gameId);
  const mine = useMemo(() => wearables(q.data?.items), [q.data]);
  if (!SHOPS[gameId]) return null;
  const ready = missions.data ? readyMissions(missions.data).length : 0;
  const owned = (q.data?.items ?? []).filter((i) => i.owned).length;
  const row = (
    <ListRow
      leading={<Image source={ART.chest} accessibilityIgnoresInvertColors style={{ width: 44, height: 44 }} />}
      title={t('gameShop.entry')}
      subtitle={q.data ? t('gameShop.ownedOf', { owned: formatNumber(owned), total: formatNumber(q.data.items.length) }) : t('gameShop.entryLine')}
      trailing={ready > 0 ? <Badge label={formatNumber(ready)} tone="primary" /> : undefined}
      onPress={() => router.push(ready > 0 ? ROUTES.gameShop(gameId, 'missions') : ROUTES.gameShop(gameId))}
    />
  );
  const look = mine.length > 0 ? <MyLook gameId={gameId} mine={mine} /> : null;
  if (!bare) return <ListGroup>{row}{look}</ListGroup>;
  // One child of somebody else's group: the hairline between the two rows is drawn here.
  return look ? <><View style={{ borderBottomWidth: 1, borderBottomColor: colors.border }}>{row}</View>{look}</> : row;
}

/** The games in which finished missions wait to be taken; nothing when there are none. */
export function ReadyMissions({ onLeave, withApp = true }: { onLeave?: () => void; withApp?: boolean }) {
  const t = useT();
  const labels = useEconomyLabels();
  const waiting = useOffered((useMissionsWaiting().data ?? NONE).map((w) => ({ ...w, id: w.gameId }))).filter((w) => w.count > 0 && (withApp || w.gameId !== 'global'));
  if (waiting.length === 0) return null;
  return (
    <ListGroup title={t('gameShop.ready')}>
      {waiting.map(({ gameId: id, count: n }) => (
        <ListRow
          key={id}
          leading={SHOPS[id] ? <View><GameThumb gameId={id} size={44} /></View> : undefined}
          icon={SHOPS[id] ? undefined : 'flag'}
          title={labels.scope(id)}
          trailing={<Badge label={formatNumber(n)} tone="primary" />}
          onPress={() => { onLeave?.(); router.push(SHOPS[id] ? ROUTES.gameShop(id, 'missions') : ROUTES.rewards); }}
        />
      ))}
    </ListGroup>
  );
}
