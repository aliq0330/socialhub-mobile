import type { LookFont } from './gameLook';

/** The display typeface files of the game looks (SIL OFL 1.1, assets/fonts/games/THIRD_PARTY.md). Only the open game's file is loaded. */
export const GAME_FONTS: Readonly<Record<LookFont, number>> = {
  Righteous_400Regular: require('../../../assets/fonts/games/Righteous_400Regular.ttf') as number,
  ReemKufi_700Bold: require('../../../assets/fonts/games/ReemKufi_700Bold.ttf') as number,
  PatrickHand_400Regular: require('../../../assets/fonts/games/PatrickHand_400Regular.ttf') as number,
  Overpass_800ExtraBold: require('../../../assets/fonts/games/Overpass_800ExtraBold.ttf') as number,
  BarlowCondensed_800ExtraBold_Italic: require('../../../assets/fonts/games/BarlowCondensed_800ExtraBold_Italic.ttf') as number,
  YesevaOne_400Regular: require('../../../assets/fonts/games/YesevaOne_400Regular.ttf') as number,
  RussoOne_400Regular: require('../../../assets/fonts/games/RussoOne_400Regular.ttf') as number,
  Baloo2_800ExtraBold: require('../../../assets/fonts/games/Baloo2_800ExtraBold.ttf') as number,
  Kalam_700Bold: require('../../../assets/fonts/games/Kalam_700Bold.ttf') as number,
  PlayfairDisplay_800ExtraBold: require('../../../assets/fonts/games/PlayfairDisplay_800ExtraBold.ttf') as number,
  ElMessiri_700Bold: require('../../../assets/fonts/games/ElMessiri_700Bold.ttf') as number,
  Bangers_400Regular: require('../../../assets/fonts/games/Bangers_400Regular.ttf') as number,
  Limelight_400Regular: require('../../../assets/fonts/games/Limelight_400Regular.ttf') as number,
  GrenzeGotisch_700Bold: require('../../../assets/fonts/games/GrenzeGotisch_700Bold.ttf') as number,
  CarterOne_400Regular: require('../../../assets/fonts/games/CarterOne_400Regular.ttf') as number,
  PaytoneOne_400Regular: require('../../../assets/fonts/games/PaytoneOne_400Regular.ttf') as number,
  BebasNeue_400Regular: require('../../../assets/fonts/games/BebasNeue_400Regular.ttf') as number,
  Audiowide_400Regular: require('../../../assets/fonts/games/Audiowide_400Regular.ttf') as number,
  Lalezar_400Regular: require('../../../assets/fonts/games/Lalezar_400Regular.ttf') as number,
  BerkshireSwash_400Regular: require('../../../assets/fonts/games/BerkshireSwash_400Regular.ttf') as number,
  CaveatBrush_400Regular: require('../../../assets/fonts/games/CaveatBrush_400Regular.ttf') as number,
  SairaStencilOne_400Regular: require('../../../assets/fonts/games/SairaStencilOne_400Regular.ttf') as number,
};
