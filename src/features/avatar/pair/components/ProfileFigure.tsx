import { useMemo } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { PROFILE_HERO_HEIGHT, useHeroWall } from '@/shared/components';

import { Avatar3DView } from '../../creator3d/components/Avatar3DView';
import type { Figure } from '../../creator3d/components/CreatorViewport';
import type { AvatarCreatorConfig } from '../../creator3d/engine/types';
import { useCreatorAvatarOf } from '../../creator3d/hooks/creatorQueries';
import { standsOf, type Pair, type PairKind } from '../engine/pair';
import { useHeroRests } from '../hooks/usePairs';

const HEIGHT = PROFILE_HERO_HEIGHT - 70;

/** Two avatars side by side, standing as the two are to each other. */
export function PairView({ owner, other, kind, height, label }: { owner: AvatarCreatorConfig; other: AvatarCreatorConfig; kind: PairKind; height: number; label: string }) {
  const figures = useMemo((): [Figure, Figure] => {
    const [a, b] = standsOf(kind, owner.sex, other.sex);
    return [
      { config: owner, clip: a.clip, stand: a },
      { config: other, clip: b.clip, stand: b },
    ];
  }, [owner, other, kind]);
  return <Avatar3DView config={owner} pair={figures} height={height} label={label} portrait />;
}

/** The avatar at the top of a profile page, with the one its owner stands together with (`pair`); alone when there is nobody, or their avatar may not be seen. */
export function ProfileFigure({ config, name, label, pair, waiting }: { config: AvatarCreatorConfig; name: string; label: string; pair: Pair | null | undefined; waiting: boolean }) {
  const t = useT();
  const { colors } = useTheme();
  const rests = useHeroRests();
  const partner = useCreatorAvatarOf(pair?.partner.id ?? null);
  const other = pair ? (partner.data?.config ?? null) : null;
  useHeroWall(pair && other ? colors.pairWall[pair.kind] : null);
  // The 3D view is built once, when it is known whether one or two stand in it.
  if (rests || waiting || (pair && partner.isPending)) return <View style={{ height: HEIGHT }} />;
  if (pair && other) return <PairView owner={config} other={other} kind={pair.kind} height={HEIGHT} label={t('avatarCreator.pair.label', { first: name, second: pair.partner.name })} />;
  return <Avatar3DView config={config} height={HEIGHT} label={label} portrait />;
}
