import { useRef, useState } from 'react';
import { Image, View } from 'react-native';
import { router } from 'expo-router';

import { ROUTES } from '@/core/config/routes';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { useEconomyMe, useRefreshEconomy } from '@/features/rewards';
import { Button, Coins, Notice, Sheet, Text } from '@/shared/components';
import { newId } from '@/shared/utils/id';

import type { ClothId } from '../engine/types';
import { useWardrobe } from '../hooks/useWardrobe';
import { clothLabel } from '../labels';
import { CLOTH_PICTURES } from '../pictures';
import { wardrobeService } from '../services/wardrobeService';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 14, padding: 10, paddingRight: 16, borderRadius: t.radius.xl, backgroundColor: t.colors.surface },
  picture: { width: 64, height: 76, borderRadius: 16 },
  line: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, paddingHorizontal: 4 },
});

/** Saving a look with clothes that are only tried on: buy them now, or take them off. */
export function BoutiqueSheet({ items, visible, onClose, onBought, onTakeOff }: { items: readonly ClothId[]; visible: boolean; onClose: () => void; onBought: () => void; onTakeOff: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const shop = useWardrobe();
  const balance = useEconomyMe().data?.wallet.balance ?? 0;
  const refresh = useRefreshEconomy();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requests = useRef(new Map<ClothId, string>());
  const total = items.reduce((sum, id) => sum + (shop.priceOf(id) ?? 0), 0);
  const short = total - balance;
  const buy = async () => {
    setBusy(true);
    setError(null);
    for (const id of items) {
      const price = shop.priceOf(id);
      if (price === null) continue;
      const request = requests.current.get(id) ?? newId();
      requests.current.set(id, request);
      const r = await wardrobeService.buy(id, request, price);
      if ('code' in r) {
        setBusy(false);
        refresh();
        if (r.code === 'price_changed') void shop.refetch();
        return setError(
          r.code === 'network' ? t('common.shared.checkConnectionTryAgain')
          : r.code === 'price_changed' ? t('multiplayer.errors.priceChanged')
          : r.code === 'not_enough_coins' ? t('multiplayer.errors.notEnoughCoins')
          : t('common.shared.somethingWentWrongPleaseTry'),
        );
      }
      shop.set(r.bought);
    }
    setBusy(false);
    refresh();
    onBought();
  };
  return (
    <Sheet scroll visible={visible} title={t('avatarCreator.boutique.title')} onClose={onClose}>
      <Text tone="secondary">{t('avatarCreator.boutique.hint')}</Text>
      {items.map((id) => (
        <View key={id} style={styles.row}>
          <Image source={CLOTH_PICTURES[id]} resizeMode="contain" style={styles.picture} />
          <Text variant="bodyStrong" style={{ flex: 1 }}>{clothLabel(id)}</Text>
          <Coins value={shop.priceOf(id) ?? 0} size={16} />
        </View>
      ))}
      <View style={styles.line}>
        <Text variant="caption" tone="secondary">{t('multiplayer.roomTime.yourCoins')}</Text>
        <Coins value={balance} size={15} />
      </View>
      {short > 0 ? <Notice tone="warning" message={t('multiplayer.roomTime.missing', { count: short })} /> : null}
      {error ? <Notice tone="error" message={error} /> : null}
      {short > 0 ? (
        <Button label={t('multiplayer.roomTime.earn')} icon="gift" onPress={() => { onClose(); router.push(ROUTES.rewards); }} />
      ) : (
        <Button label={t('avatarCreator.boutique.buy', { count: total })} loading={busy} onPress={() => void buy()} />
      )}
      <Button variant="secondary" label={t('avatarCreator.boutique.takeOff')} disabled={busy} onPress={onTakeOff} />
    </Sheet>
  );
}
