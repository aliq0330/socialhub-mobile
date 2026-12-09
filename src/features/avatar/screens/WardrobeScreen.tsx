import { ItemBrowser, CLOTHING_CATEGORIES } from '../components/ItemBrowser';
import { StepScreen } from '../components/StepScreen';

/** Screen 5 of 10: wardrobe. Choosing a top never removes the bottom; a dress or suit covers them without deleting them. */
export function AvatarWardrobeScreen() {
  return (
    <StepScreen title="Wardrobe" hint="Tap an item to wear it, tap again to take it off. Heart items to find them quickly." next="/avatar/colors">
      <ItemBrowser categoryIds={CLOTHING_CATEGORIES} />
    </StepScreen>
  );
}
