import { Image, View, type ImageSourcePropType } from 'react-native';

import { demoPortrait } from '@/core/demo';
import { useFaceSex, type FaceSex } from '@/core/faces';
import { FRAME_ART, FRAME_HOLE, useFrameOf } from '@/core/frames';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';

import { Photo } from './Photo';
import { Text } from './Text';

/** Head renders of the app's two avatars (assets/canli, made from assets/avatars). */
const FACES: Record<FaceSex, ImageSourcePropType> = {
  female: require('../../../assets/canli/face_female.webp'),
  male: require('../../../assets/canli/face_male.webp'),
};

interface AvatarProps {
  name: string;
  size?: number;
  online?: boolean;
  /** Photo URL. Without one the person's avatar face is shown, and without an avatar their initials. */
  uri?: string | null;
  /** Whose face to show. */
  userId?: string | null;
  /** The face, when the caller already knows it. */
  sex?: FaceSex | null;
  /** Rounded square instead of a circle (groups, communities). */
  square?: boolean;
  /** Lime ring (selected, or online). */
  ring?: boolean;
  /** The profile frame to draw (item id), to show one in the store. Left out: the one the person wears. It is drawn at every size, everywhere. */
  frame?: string;
  /** The frame stays (nearly) inside `size`: for a face that already has a ring around it which says something (a player's colour, chosen, talking). */
  snug?: boolean;
  /** Background tone (index into `colors.accents`); picked from the person otherwise. */
  tone?: number;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '?';
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + second).toUpperCase();
}

/** A stable tone per person. */
export function toneIndex(key: string, count: number): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return h % count;
}

/** With a frame the picture shrinks a little, so the frame reaches only an eighth of the size beyond its place in the layout. */
const FRAMED = 0.8;
const FRAMED_SNUG = 0.7;

export function Avatar({ name, size: place = 40, online, uri, userId, sex, square, ring, frame, snug, tone: fixedTone }: AvatarProps) {
  const t = useT();
  const { colors } = useTheme();
  const portrait = square ? null : demoPortrait(userId);
  const loaded = useFaceSex(uri || sex || square || portrait ? null : userId);
  const face = sex ?? loaded;
  const worn = useFrameOf(square || frame ? null : userId);
  const art = square ? undefined : FRAME_ART[frame ?? worn ?? ''];
  const size = art ? Math.round(place * (snug ? FRAMED_SNUG : FRAMED)) : place;
  const r = square ? Math.round(size / 3) : size / 2;
  const tone = colors.accents[(fixedTone ?? toneIndex(userId || name, colors.accents.length)) % colors.accents.length]!;
  const inner = { position: 'absolute' as const, width: size, height: size, borderRadius: r };
  return (
    <View accessibilityLabel={t('common.avatar.avatarOf', { name })} style={{ width: place, height: place, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: size, height: size, borderRadius: r, overflow: 'hidden', backgroundColor: tone, alignItems: 'center', justifyContent: 'center' }}>
        {uri ? (
          <Photo source={{ uri }} style={inner} />
        ) : portrait ? (
          <Image source={portrait} accessibilityIgnoresInvertColors style={inner} />
        ) : face && !square ? (
          <Image source={FACES[face]} accessibilityIgnoresInvertColors style={inner} />
        ) : (
          <Text variant="captionStrong" style={{ color: colors.onAccent, fontSize: Math.round(size * 0.34), lineHeight: Math.round(size * 0.46) }}>
            {initials(name)}
          </Text>
        )}
      </View>
      {art ? <Image source={art} accessibilityIgnoresInvertColors style={{ position: 'absolute', width: size / FRAME_HOLE, height: size / FRAME_HOLE }} /> : null}
      {art && online ? <View style={{ position: 'absolute', right: 0, bottom: 0, width: Math.max(12, place * 0.22), height: Math.max(12, place * 0.22), borderRadius: 99, borderWidth: 2, borderColor: colors.background, backgroundColor: colors.success }} /> : null}
      {!art && (online || ring) ? <View pointerEvents="none" style={{ position: 'absolute', left: -2, top: -2, right: -2, bottom: -2, borderRadius: r + 2, borderWidth: 2, borderColor: colors.primary }} /> : null}
    </View>
  );
}
