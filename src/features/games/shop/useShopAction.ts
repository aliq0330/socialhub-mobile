import { router } from 'expo-router';
import { useState } from 'react';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useEconomyLabels, useEconomyUser, useEquip, usePurchase, useStoreOffers, useWear } from '@/features/rewards';
import { usableIn, type EconomyItem } from '@/features/rewards/public';
import type { IconName } from '@/shared/components';

import { priceOf, valueOf, type Price } from './shelf';

export interface ShopAction { label: string; icon: IconName; quiet?: boolean; disabled?: boolean; loading?: boolean; run: () => void }
export interface ShopNote { tone: 'success' | 'error'; message: string }

/**
 * The one thing to do with an item now (buy, wear, take off, go to the garage, sign in) for the item's sheet and the fitting room. The server
 * decides about price, level and owner; a price that changed meanwhile is never charged. `bought` = it has just become mine: show the reveal.
 */
export function useShopAction(item: EconomyItem, level: number, coins: number, onLeave: () => void): {
  price: Price | null; action: ShopAction | null; note: ShopNote | null; bought: boolean; settle: () => void; wear: () => Promise<void>; canWear: boolean; busy: boolean;
} {
  const t = useT();
  const labels = useEconomyLabels();
  const { live } = useEconomyUser();
  const offers = useStoreOffers(item.gameId);
  const buy = usePurchase();
  const equip = useEquip();
  const { wear, takeOff, busy } = useWear(item.gameId);
  const [note, setNote] = useState<ShopNote | null>(null);
  const [bought, setBought] = useState(false);
  const name = labels.item(item.id);
  const price = priceOf(item, offers.data);
  const garage = item.slot === 'vehicle' || item.slot === 'paint';
  const profile = item.globalSlot !== null && usableIn(item, 'profile');
  const canWear = !garage && !profile && item.slot !== 'collection';
  const said = (e: unknown, other: string): ShopNote => ({ tone: 'error', message: e instanceof Error ? e.message : other });

  const purchase = async () => {
    if (!price) return;
    setNote(null);
    try {
      await buy.mutateAsync({ itemId: item.id, expected: price.now });
      setBought(true);
    } catch (e) {
      setNote(said(e, t('common.shared.somethingWentWrongPleaseTry')));
      void offers.refetch();
    }
  };
  const put = async (on: boolean) => {
    setNote(null);
    const done = on ? await wear(item.slot, valueOf(item)) : await takeOff(item.slot);
    setNote(done ? (on ? { tone: 'success', message: t('gameShop.worn', { item: name }) } : null) : { tone: 'error', message: t('gameShop.wearRefused') });
  };
  const showOnProfile = async () => {
    setNote(null);
    try {
      await equip.mutateAsync({ itemId: item.id, scope: 'global' });
      setNote({ tone: 'success', message: t('gameShop.worn', { item: name }) });
    } catch (e) {
      setNote(said(e, t('gameShop.wearRefused')));
    }
  };

  const action = ((): ShopAction | null => {
    if (!live) return { label: t('gameShop.signInButton'), icon: 'login', run: () => { onLeave(); router.push(ROUTES.login); } };
    if (item.owned) {
      if (garage) return { label: t('gameShop.garage'), icon: 'car', run: () => { onLeave(); router.push(ROUTES.gameSolo('racing')); } };
      if (profile) return { label: t('gameShop.onProfile'), icon: 'profile', loading: equip.isPending, run: () => void showOnProfile() };
      if (item.slot === 'collection') return null;
      return item.equipped ? { label: t('gameShop.takeOff'), icon: 'close', quiet: true, loading: busy, run: () => void put(false) } : { label: t('gameShop.wear'), icon: 'check', loading: busy, run: () => void put(true) };
    }
    if (!price || level < price.minLevel) return null;
    const short = price.now - coins;
    if (short > 0) return { label: t('gameShop.missing', { coins: formatNumber(short) }), icon: 'lock', disabled: true, run: () => {} };
    return { label: t('gameShop.buy', { coins: formatNumber(price.now) }), icon: 'coin', loading: buy.isPending, run: () => void purchase() };
  })();
  return { price, action, note, bought, settle: () => setBought(false), wear: () => put(true), canWear, busy };
}
