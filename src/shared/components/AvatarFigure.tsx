import { Image, type ImageStyle, type StyleProp } from 'react-native';

export type FigureSex = 'male' | 'female';

const FULL = {
  male: require('../../../assets/avatars/previews/male_full.png'),
  female: require('../../../assets/avatars/previews/female_full.png'),
} as const;
const FACE = {
  male: require('../../../assets/avatars/previews/male_face.png'),
  female: require('../../../assets/avatars/previews/female_face.png'),
} as const;

interface AvatarFigureProps {
  sex: FigureSex;
  /** `full` is the standing body (600 × 1000); `face` the close-up. */
  shot?: 'full' | 'face';
  /** Height in points; width follows the picture's aspect ratio. */
  height: number;
  style?: StyleProp<ImageStyle>;
}

const ASPECT = { full: 0.6, face: 0.975 } as const;

/** A still picture of one of the two registered avatars, for the 2D screens (welcome, home hero, placeholders). */
export function AvatarFigure({ sex, shot = 'full', height, style }: AvatarFigureProps) {
  const source = shot === 'full' ? FULL[sex] : FACE[sex];
  return <Image source={source} accessibilityIgnoresInvertColors resizeMode="contain" style={[{ height, width: height * ASPECT[shot] }, style]} />;
}
