import { translate } from '@/core/i18n';
import Svg from 'react-native-svg';

import type { AvatarRendererAdapter, AvatarRendererProps } from './types';
import { VIEWBOX, renderAvatarArt } from './svgArt';

const FULL = `0 0 ${VIEWBOX.width} ${VIEWBOX.height}`;

/** Head and shoulders, for lists and small avatars. Cropped from the same drawing. */
const BUST = '30 18 140 150';

function Svg2D({ config, size, framing = 'full' }: AvatarRendererProps) {
  const bust = framing === 'bust';
  const [vw, vh] = bust ? [140, 150] : [VIEWBOX.width, VIEWBOX.height];
  return (
    <Svg width={(size * vw) / vh} height={size} viewBox={bust ? BUST : FULL}>
      {renderAvatarArt(config)}
    </Svg>
  );
}

/** The renderer that works today, in Expo Go, on iOS and Android. Draws the avatar from its config. */
export const svg2dRenderer: AvatarRendererAdapter = {
  id: 'svg2d',
  get label() { return translate('avatar.svg2DRenderer.text2DIllustration'); },
  kind: '2d',
  // A still illustration: it can show the idle pose only. Other ids are refused, not faked.
  supportedAnimations: ['idle'],
  probe: () => ({ available: true }),
  Component: Svg2D,
};
