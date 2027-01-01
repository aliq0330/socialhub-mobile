import { PUBLIC_PROFILE_EXTENSION, type PublicProfileSection } from '@/features/account/public';
import { withModuleGate, withSectionGate, type FeatureModule } from '@/core/modules';

import { translate } from '@/core/i18n';
import { CHAT_ATTACHED_CARD_EXTENSION, CHAT_PANEL_EXTENSION, type ChatAttachedCard, type ChatPanel } from '@/features/chat/public';

import { ChatGiftCard } from './chat/ChatGiftCard';
import { GiftIcon } from './chat/GiftIcon';
import { GiftPanel } from './chat/GiftPanel';
import { DailyBanner } from './components/DailyBanner';
import { PublicEconomySection } from './components/PublicEconomySection';
import { GiftsRow, LevelStat, RewardsRow } from './components/ProfileStatsBits';
import { manifest } from './manifest';
import { installFrameLoader } from './services/frameService';
import { GameCareerScreen as GameCareerScreenBase } from './screens/GameCareerScreen';
import { GameItemsScreen as GameItemsScreenBase } from './screens/GameItemsScreen';
import { GiftsScreen as GiftsScreenBase } from './screens/GiftsScreen';
import { LeaderboardScreen } from './screens/LeaderboardScreen';
import { RewardsCenterScreen as RewardsCenterScreenBase } from './screens/RewardsCenterScreen';
import { ShowcaseScreen as ShowcaseScreenBase } from './screens/ShowcaseScreen';
import { WalletScreen as WalletScreenBase } from './screens/WalletScreen';

// Round pictures show the frame a person wears (shared `Avatar`).
installFrameLoader();

const publicProfileSection: PublicProfileSection = { id: 'rewards.public', order: 60, component: withSectionGate(manifest.id, PublicEconomySection) };

/** Gifts in a chat: the present beside the message box, and the card of a gift. */
const chatPanel: ChatPanel = { id: 'gifts', order: 20, label: () => translate('rewards.inChat.title'), Icon: GiftIcon, Panel: GiftPanel, open: (c) => ({ ground: c.giftCard.bottom, ring: c.present.lid }) };
const chatGiftCard: ChatAttachedCard = { kind: 'gift', component: ChatGiftCard };

export const rewardsModule: FeatureModule = {
  manifest,
  contributions: {
    homeSections: [{ id: 'rewards.daily', order: 5, component: withSectionGate(manifest.id, DailyBanner) }],
    profileStats: [{ id: 'rewards.level', order: 20, component: withSectionGate(manifest.id, LevelStat) }],
    profileLinks: [
      { id: 'rewards.center', order: 10, component: withSectionGate(manifest.id, RewardsRow) },
      { id: 'rewards.gifts', order: 30, component: withSectionGate(manifest.id, GiftsRow) },
    ],
  },
  extensions: { [PUBLIC_PROFILE_EXTENSION]: [publicProfileSection], [CHAT_PANEL_EXTENSION]: [chatPanel], [CHAT_ATTACHED_CARD_EXTENSION]: [chatGiftCard] },
};

export const RewardsCenterScreen = withModuleGate(manifest.id, RewardsCenterScreenBase);
export const GameCareerScreen = withModuleGate(manifest.id, GameCareerScreenBase);
export const GameItemsScreen = withModuleGate(manifest.id, GameItemsScreenBase);
export const RewardsLeaderboardScreen = withModuleGate(manifest.id, LeaderboardScreen);
export const WalletScreen = withModuleGate(manifest.id, WalletScreenBase);
export const GiftsScreen = withModuleGate(manifest.id, GiftsScreenBase);
export const ShowcaseScreen = withModuleGate(manifest.id, ShowcaseScreenBase);

export { useAchievements, useOwnedRewardItems, useRefreshRewards, useRewardsSummary, useUnlockReward } from './hooks/useRewards';
export { RewardPaintShop } from './components/RewardShop';
export type { Achievement, RecentReward, RewardItem, RewardsSummary } from './types';
export { useGiftCatalog, usePublicEconomy, useRoomGifts, useAchievementProgress, useEconomyMe, useEconomyUser, useEquip, useGameCareer, useMissionList, useMissionsWaiting, useMyBag, useOwnedScopeItemIds, usePurchase, usePurchaseSet, useRefreshEconomy, useScopeItems, useSessionReward, useStoreOffers, useUnequip } from './hooks/useEconomy';
export { giftArt } from './components/giftArt';
export { useEconomyLabels } from './components/economyLabels';
export { useRuleText } from './components/ItemCard';
export { TryOn, useSyncWorn, useTryingSlot, useWear, useWorn } from './hooks/useWorn';
export { RewardFeedbackView, SessionRewardFeedback } from './components/RewardFeedback';
export type { EconomyItem, EconomyMe, GameCareer, RewardFeedbackData, ScopeItems, StoreOffers } from './types/economy';
/** The daily login and the missions of a scope as cards, for sheets on other pages. */
export { DailyLoginCard } from './components/DailyLoginCard';
export { MissionList } from './components/MissionList';
