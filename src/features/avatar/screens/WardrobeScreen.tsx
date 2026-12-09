import { ItemBrowser, CLOTHING_CATEGORIES } from '../components/ItemBrowser';
import { StepScreen } from '../components/StepScreen';
import { useT } from '@/core/i18n';

/** Screen 5 of 10: wardrobe. Choosing a top never removes the bottom; a dress or suit covers them without deleting them. */
export function AvatarWardrobeScreen() {
  const t = useT();
  return (
    <StepScreen title={t('common.shared.wardrobe')} hint={t('avatar.avatarWardrobeScreen.tapItemWearTapAgain')} next="/avatar/colors">
      <ItemBrowser categoryIds={CLOTHING_CATEGORIES} />
    </StepScreen>
  );
}
