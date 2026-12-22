import { Image, type ImageSourcePropType, type ImageStyle, type StyleProp } from 'react-native';

/** Studio pictures of the cars (rendered from the same models the race draws: tools/racing/finish_cars.py). */
const PICTURES: Readonly<Record<string, ImageSourcePropType>> = {
  aurora_gt: require('../../../../../../assets/racing/cars/aurora_gt.webp') as ImageSourcePropType,
  vortex_r: require('../../../../../../assets/racing/cars/vortex_r.webp') as ImageSourcePropType,
  nomad_x: require('../../../../../../assets/racing/cars/nomad_x.webp') as ImageSourcePropType,
  falcon_s: require('../../../../../../assets/racing/cars/falcon_s.webp') as ImageSourcePropType,
  pulse_e: require('../../../../../../assets/racing/cars/pulse_e.webp') as ImageSourcePropType,
};

/** A car's picture, twice as wide as high; decoration only (the name stands next to it). */
export function CarPicture({ vehicleId, width, dimmed = false, style }: { vehicleId: string; width: number; dimmed?: boolean; style?: StyleProp<ImageStyle> }) {
  const source = PICTURES[vehicleId] ?? PICTURES.aurora_gt!;
  return <Image source={source} resizeMode="contain" accessible={false} style={[{ width, height: width / 2, opacity: dimmed ? 0.4 : 1 }, style]} />;
}
