import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Button, Chip, EmptyState, ErrorState, Icon, Text, type IconName } from '@/shared/components';

import { AVATAR_CATALOG } from '../catalog';
import { categoriesFor, defaultColorId, equipItem, findColor, getWorn, listItems, paletteFor, recolorSlot, unequipSlot, getItem } from '../domain/avatarLogic';
import type { OutfitCategoryId, SlotId } from '../domain/types';
import { useAvatarEditor } from '../hooks/AvatarEditorContext';
import { useFavoriteItems, useSetFavoriteItem } from '../hooks/avatarQueries';

import { Group, Swatches } from './Controls';
import { useT } from '@/core/i18n';
import { catalogLabel } from '../domain/catalogText';

const createStyles = (t: Theme) => ({
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  item: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: t.spacing.md,
    padding: t.spacing.md,
    minHeight: 56,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  itemOn: { borderColor: t.colors.primary, backgroundColor: t.colors.primarySoft },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: t.colors.border },
  grow: { flex: 1 },
  list: { gap: t.spacing.sm },
  heart: { width: 44, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const },
});

/** Slots that are removed together with the item shown in their category. */
export function ItemBrowser({ categoryIds }: { categoryIds: readonly OutfitCategoryId[] }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { config, update } = useAvatarEditor();
  const favorites = useFavoriteItems();
  const setFavorite = useSetFavoriteItem();
  const typeId = config.characterType;

  const categories = useMemo(() => categoriesFor(typeId).filter((c) => categoryIds.includes(c.id)), [typeId, categoryIds]);
  const [selected, setSelected] = useState<OutfitCategoryId | 'favorites'>(categories[0]?.id ?? 'top');
  const favoriteIds = useMemo(() => new Set(favorites.data ?? []), [favorites.data]);

  const items = useMemo(() => {
    if (selected === 'favorites') {
      return listItems({ typeId, favorites: favoriteIds, onlyFavorites: true }).filter((i) => categoryIds.includes(i.category));
    }
    return listItems({ typeId, category: selected });
  }, [selected, typeId, favoriteIds, categoryIds]);

  const wornOf = (slot: SlotId) => getWorn(config, slot);

  return (
    <View style={{ gap: 16 }}>
      <View style={styles.chips}>
        {categories.map((c) => (
          <Chip key={c.id} label={catalogLabel(c.label)} icon={c.icon as IconName} selected={selected === c.id} onPress={() => setSelected(c.id)} />
        ))}
        <Chip label={t('avatar.itemBrowser.favourites')} icon="heart-outline" selected={selected === 'favorites'} onPress={() => setSelected('favorites')} />
      </View>

      {favorites.isError ? <ErrorState title={t('avatar.itemBrowser.favouritesUnavailable')} message={t('avatar.itemBrowser.favouritesCouldLoadedStillPick')} onRetry={() => void favorites.refetch()} /> : null}

      {items.length === 0 ? (
        <EmptyState
          icon={selected === 'favorites' ? 'heart-outline' : 'shirt-outline'}
          title={selected === 'favorites' ? t('avatar.itemBrowser.favouritesYet') : t('avatar.itemBrowser.nothingHereYet')}
          description={selected === 'favorites' ? t('avatar.itemBrowser.tapHeartItemKeepHere') : t('avatar.itemBrowser.thereItemsCategoryCharacterYet')}
        />
      ) : (
        <View style={styles.list}>
          {items.map((item) => {
            const worn = wornOf(item.slot);
            const on = worn?.itemId === item.id;
            const colorId = on ? worn.colorId : defaultColorId(item);
            const hex = findColor(paletteFor(item), colorId)?.hex ?? '#888888';
            const fav = favoriteIds.has(item.id);
            return (
              <View key={item.id} style={[styles.item, on ? styles.itemOn : null]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={on ? t('avatar.itemBrowser.wornTapToRemove', { name: catalogLabel(item.name) }) : catalogLabel(item.name)}
                  accessibilityState={{ selected: on }}
                  onPress={() =>
                    update((c) => {
                      if (on) return unequipSlot(c, item.slot);
                      const r = equipItem(c, item.id);
                      return r.ok ? r.config : c;
                    })
                  }
                  style={[styles.grow, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}
                >
                  <View style={[styles.dot, { backgroundColor: hex }]} />
                  <Text variant="bodyStrong" style={styles.grow} numberOfLines={1}>
                    {catalogLabel(item.name)}
                  </Text>
                  {on ? <Icon name="checkmark-circle" tone="accent" /> : null}
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={fav ? t('avatar.itemBrowser.removeFavourites', { name: catalogLabel(item.name) }) : t('avatar.itemBrowser.addFavourites', { name: catalogLabel(item.name) })}
                  onPress={() => setFavorite.mutate({ itemId: item.id, favorite: !fav })}
                  style={styles.heart}
                >
                  <Icon name={fav ? 'heart' : 'heart-outline'} tone={fav ? 'primary' : 'secondary'} />
                </Pressable>
              </View>
            );
          })}
        </View>
      )}
      {setFavorite.isError ? (
        <Text variant="caption" tone="secondary">
          {t('avatar.itemBrowser.couldUpdateFavouritesCheckConnection')}</Text>
      ) : null}
    </View>
  );
}

/** Recolour or remove each worn piece. Removing the top never touches the bottom. */
export function WornPieces({ slots }: { slots: readonly SlotId[] }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { config, update } = useAvatarEditor();
  const worn = slots.map((slot) => ({ slot, entry: getWorn(config, slot) })).filter((w) => w.entry);
  if (worn.length === 0) {
    return <EmptyState icon="color-palette-outline" title={t('avatar.wornPieces.nothingWornHere')} description={t('avatar.wornPieces.pickItemFirstThenChange')} />;
  }
  return (
    <View style={{ gap: 20 }}>
      {worn.map(({ slot, entry }) => {
        const item = entry ? getItem(entry.itemId) : undefined;
        if (!entry || !item) return null;
        return (
          <Group key={slot} label={catalogLabel(item.name)}>
            <Swatches colors={paletteFor(item)} value={entry.colorId} onChange={(id) => update((c) => recolorSlot(c, slot, id))} />
            <View style={styles.chips}>
              <Button label={t('common.shared.remove')} variant="ghost" compact icon="close-circle-outline" onPress={() => update((c) => unequipSlot(c, slot))} />
            </View>
          </Group>
        );
      })}
    </View>
  );
}

export const CLOTHING_CATEGORIES: readonly OutfitCategoryId[] = ['top', 'bottom', 'shoes', 'outerwear', 'suit', 'dress', 'wedding_dress', 'sportswear', 'casualwear'];
export const ACCESSORY_CATEGORIES: readonly OutfitCategoryId[] = ['hat', 'glasses', 'bag', 'jewelry', 'accessory'];
export { AVATAR_CATALOG };
