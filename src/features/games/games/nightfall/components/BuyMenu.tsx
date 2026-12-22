import { Pressable, ScrollView, View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Text } from '@/shared/components';

import { EMPTY_HUD, clockText, useHudPart } from '../client/hud.ts';
import { useNightfallNet } from '../client/net.ts';
import type { Team } from '../engine/map.ts';
import type { BuyItem } from '../engine/weapons.ts';
import { EQUIPMENT, GRENADES, WEAPONS, canTeamBuy, isWeaponId } from '../engine/weapons.ts';
import { MatchSheet } from './MatchSheet.tsx';

/**
 * Buy menu: every weapon, armour, grenade and the kit with its price; what you cannot buy now says why. The server checks every
 * purchase again (zone, time, team, money, already owned); its answer comes back as a notice here.
 */
const createStyles = (t: Theme) => ({
  section: { gap: t.spacing.xs, marginBottom: t.spacing.md },
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  item: { minWidth: 150, flexGrow: 1, flexBasis: 150, padding: t.spacing.sm, borderRadius: t.radius.md, backgroundColor: t.colors.surfaceSecondary, gap: 2 },
  itemOff: { opacity: 0.45 },
  itemOwned: { borderWidth: 1, borderColor: t.colors.success },
  row: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, gap: t.spacing.sm },
  head: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, marginBottom: t.spacing.sm, gap: t.spacing.sm, flexWrap: 'wrap' as const },
});

const SECTIONS: { key: 'rifles' | 'heavy' | 'pistols' | 'gear' | 'grenades'; items: BuyItem[] }[] = [
  { key: 'rifles', items: ['volk', 'talon'] },
  { key: 'heavy', items: ['hornet', 'longbow', 'breacher'] },
  { key: 'pistols', items: ['judge', 'viper'] },
  { key: 'gear', items: ['kevlar', 'kevlar_helmet', 'kit'] },
  { key: 'grenades', items: ['he', 'smoke'] },
];

/** Price as the server charges it (a helmet alone costs less when the vest is already full). */
export function priceOf(item: BuyItem, armor = 0): number {
  if (isWeaponId(item)) return WEAPONS[item].price;
  if (item === 'he' || item === 'smoke') return GRENADES[item].price;
  if (item === 'kevlar_helmet') return armor >= 100 ? EQUIPMENT.helmet.price : EQUIPMENT.kevlar.price + EQUIPMENT.helmet.price;
  return EQUIPMENT[item].price;
}

export function itemLabel(t: ReturnType<typeof useT>, item: BuyItem): string {
  return isWeaponId(item) ? t(`nightfall.weapons.${item}`) : t(`nightfall.items.${item}`);
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onBuy: (item: BuyItem) => void;
  onDrop: () => void;
  team: Team | null;
  /** Shooting range: everything is free, any time, for any team (the server agrees). */
  training?: boolean;
}

const CLOSED = EMPTY_HUD;

export function BuyMenu({ visible, onClose, onBuy, onDrop, team, training = false }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  // Closed it follows nothing; open only what it shows.
  const f = useHudPart((x) => (visible ? { alive: x.alive, armor: x.armor, buyLeft: Math.ceil(x.buyLeft), canBuy: x.canBuy, he: x.he, helmet: x.helmet, kit: x.kit, money: x.money, primary: x.primary, secondary: x.secondary, smoke: x.smoke } : CLOSED));
  const notice = useNightfallNet((s) => s.buyNotice);
  const owned = (item: BuyItem): boolean => {
    if (item === f.primary || item === f.secondary) return true;
    if (item === 'kevlar') return f.armor >= 100;
    if (item === 'kevlar_helmet') return f.armor >= 100 && f.helmet;
    if (item === 'kit') return f.kit;
    if (item === 'he') return f.he >= 1;
    if (item === 'smoke') return f.smoke >= 1;
    return false;
  };
  const recent = notice && Date.now() - notice.at < 4000 ? notice : null;
  return (
    <MatchSheet visible={visible} title={t('nightfall.buy.title')} onClose={onClose}>
      <View style={styles.head}>
        {training ? null : <Text variant="bodyStrong">{t('nightfall.buy.money', { amount: formatNumber(f.money) })}</Text>}
        <Text variant="caption" tone={f.canBuy ? 'secondary' : 'danger'}>
          {training ? t('nightfall.buy.freeNote') : f.canBuy ? t('nightfall.buy.closesIn', { time: clockText(f.buyLeft) }) : t('nightfall.buy.closed')}
        </Text>
      </View>
      {recent ? (
        <Text variant="caption" tone={recent.ok ? 'success' : 'danger'}>
          {recent.ok ? t('nightfall.buy.bought', { item: itemLabel(t, recent.item) }) : recent.why ? t(`nightfall.buy.reasons.${recent.why}`) : ''}
        </Text>
      ) : null}
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingBottom: 12 }}>
        {SECTIONS.map((sec) => (
          <View key={sec.key} style={styles.section}>
            <Text variant="caption" tone="secondary">{t(`nightfall.buy.sections.${sec.key}`)}</Text>
            <View style={styles.grid}>
              {sec.items.map((item) => {
                const price = training ? 0 : priceOf(item, f.armor);
                const teamOk = training || !team || canTeamBuy(team, item);
                const have = owned(item);
                const ok = f.canBuy && teamOk && !have && f.money >= price && f.alive;
                return (
                  <Pressable
                    key={item}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !ok }}
                    accessibilityLabel={`${itemLabel(t, item)}, ${t('nightfall.buy.price', { amount: formatNumber(price) })}`}
                    onPress={() => ok && onBuy(item)}
                    style={[styles.item, !ok && styles.itemOff, have && styles.itemOwned]}
                  >
                    <View style={styles.row}>
                      <Text variant="bodyStrong" numberOfLines={1}>{itemLabel(t, item)}</Text>
                      <Text variant="caption" tone={f.money >= price ? 'success' : 'danger'}>{t('nightfall.buy.price', { amount: formatNumber(price) })}</Text>
                    </View>
                    <Text variant="caption" tone="secondary" numberOfLines={2}>
                      {have ? t('nightfall.buy.owned') : !teamOk ? t('nightfall.buy.teamOnly') : isWeaponId(item) ? t(`nightfall.weaponInfo.${item}`) : t(`nightfall.itemInfo.${item}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
        {f.primary || f.secondary ? <Button label={t('nightfall.buy.drop')} variant="ghost" icon="arrow-down" onPress={onDrop} compact /> : null}
      </ScrollView>
    </MatchSheet>
  );
}
