import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, useT, type TFunction } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useVisit } from '@/features/homes';
import { ActionMenu, Button, Chip, ListGroup, ListRow, Notice, Sheet, Text, Toggle } from '@/shared/components';

import { ROOFS, type HomeStyle, type MyLand } from '../engine/land';
import type { Land } from '../hooks/useLand';

type Go = (to: Parameters<typeof router.push>[0]) => void;

/** Into my own home, or to where it is built. */
export function MyDoor({ me, built, homesOn, onGo }: { me: string; built: boolean; homesOn: boolean; onGo: Go }) {
  const t = useT();
  const { visit, busy, problem } = useVisit();
  if (!homesOn) return null;
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {built ? (
          <>
            <Button flex icon="login" label={t('map.mine.enter')} loading={busy === me} onPress={() => void visit(me)} />
            <Button flex variant="secondary" icon="pen" label={t('map.mine.edit')} onPress={() => onGo(ROUTES.homeEditor)} />
          </>
        ) : (
          <Button flex icon="home" label={t('map.mine.build')} onPress={() => onGo(ROUTES.homes)} />
        )}
      </View>
      {problem ? <Notice tone="error" message={problem} /> : null}
    </>
  );
}

/** The question before a place is given up. It comes in place of the sheet it was asked from: one sheet at a time. */
export function useLeaving(land: Land, question: string, onClose: () => void) {
  const t = useT();
  const [leaving, setLeaving] = useState(false);
  return {
    ask: () => {
      onClose();
      setTimeout(() => setLeaving(true), 350);
    },
    menu: <ActionMenu visible={leaving} title={question} onClose={() => setLeaving(false)} actions={[{ key: 'leave', label: t('map.mine.leaveYes'), icon: 'trash', danger: true, onPress: () => land.leave.mutate() }]} />,
  };
}

/** What can be done with a place, whether it is a plot or a floor. */
export function placeRows({ t, land, mine, open, onGo, onMove, onLeave }: { t: TFunction; land: Land; mine: MyLand; open: boolean; onGo: Go; onMove: () => void; onLeave: () => void }) {
  const flat = mine.flat !== null;
  return [
    land.kind === 'server' ? (
      <ListRow key="hide" icon="eye-off" title={t('map.mine.hide')} subtitle={t(flat ? 'map.building.hideNote' : 'map.mine.hideNote')} chevron={false} trailing={<Toggle value={mine.hidden} onValueChange={(hidden) => land.look.mutate({ hidden })} accessibilityLabel={t('map.mine.hide')} />} />
    ) : null,
    land.kind === 'server' && open ? <ListRow key="who" icon="key" title={t('map.mine.who')} subtitle={t('map.mine.whoNote')} onPress={() => onGo(ROUTES.homes)} /> : null,
    <ListRow key="move" icon="pin" title={t(flat ? 'map.building.move' : 'map.mine.move')} subtitle={t('map.mine.moveNote')} onPress={onMove} />,
    <ListRow key="leave" icon="trash" danger title={t(flat ? 'map.building.leave' : 'map.mine.leave')} subtitle={t('map.mine.leaveNote')} onPress={onLeave} />,
  ];
}

/** My plot: go in, change the home, and how it looks on the map. */
export function MyLandSheet({ visible, mine, where, me, built, homesOn, land, onTry, onMove, onFound, onClose }: {
  visible: boolean;
  mine: MyLand | null;
  where: string;
  me: string;
  /** Is there a home to go into? */
  built: boolean;
  homesOn: boolean;
  land: Land;
  /** Shows a look on the map that is not mine (yet); null = as it is. */
  onTry: (look: Pick<MyLand, 'style' | 'roof'> | null) => void;
  onMove: () => void;
  /** Make an apartment building of my plot. */
  onFound: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const [wish, setWish] = useState<HomeStyle | null>(null);
  const { ask, menu } = useLeaving(land, t('map.mine.leaveAsk'), onClose);
  useEffect(() => {
    if (!visible) setWish(null);
  }, [visible]);
  const now = land.land;
  if (!mine || !now) return null;
  const shown = wish?.id ?? mine.style;
  const pick = (s: HomeStyle) => {
    land.buyStyle.reset();
    if (s.owned) {
      setWish(null);
      onTry(null);
      if (s.id !== mine.style) land.look.mutate({ style: s.id });
      return;
    }
    setWish(s);
    onTry({ style: s.id, roof: mine.roof });
  };
  const wrong = land.look.error?.message ?? land.buyStyle.error?.message ?? land.leave.error?.message ?? null;
  const go = (to: Parameters<typeof router.push>[0]) => {
    onClose();
    router.push(to);
  };
  const short = wish ? Math.max(0, wish.price - now.coins) : 0;
  return (
    <>
      <Sheet visible={visible} title={t('map.mine.title')} onClose={onClose} dim={false}>
        <ScrollView style={{ maxHeight: height * 0.46 }} contentContainerStyle={{ gap: 14, paddingBottom: 4 }} showsVerticalScrollIndicator={false}>
          <Text variant="caption" tone="secondary">
            {where}
          </Text>
          {land.kind === 'phone' ? <Notice tone="info" message={t('map.mine.phone')} /> : null}
          {homesOn && !built ? <Text tone="secondary">{t('map.mine.noHome')}</Text> : null}
          <MyDoor me={me} built={built} homesOn={homesOn} onGo={go} />
          {wrong ? <Notice tone="error" message={wrong} /> : null}
          <Text variant="captionStrong" tone="secondary">
            {t('map.mine.look')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {now.styles
              .filter((s) => s.id !== 'own' || built)
              .map((s) => (
                <Chip key={s.id} label={s.owned ? t(`map.styles.${s.id}`) : `${t(`map.styles.${s.id}`)} · ${formatNumber(s.price)}`} icon={s.owned ? undefined : 'coin'} selected={shown === s.id} onPress={() => pick(s)} />
              ))}
          </View>
          {wish ? (
            <View style={{ gap: 8 }}>
              {short > 0 ? <Notice tone="info" message={t('map.plot.missing', { coins: formatNumber(short) })} /> : null}
              <Button
                icon="coin"
                label={t('map.mine.buyStyle', { name: t(`map.styles.${wish.id}`), coins: formatNumber(wish.price) })}
                disabled={short > 0}
                loading={land.buyStyle.isPending}
                onPress={() =>
                  land.buyStyle.mutate(
                    { id: wish.id, expected: wish.price },
                    {
                      onSuccess: () => {
                        setWish(null);
                        onTry(null);
                      },
                    },
                  )
                }
              />
            </View>
          ) : null}
          {shown === 'own' ? null : (
            <>
              <Text variant="captionStrong" tone="secondary">
                {t('map.mine.roof')}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }} accessibilityRole="radiogroup">
                {ROOFS.map((c, i) => (
                  <Pressable
                    key={c}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: mine.roof === i }}
                    accessibilityLabel={t('map.mine.roofNo', { n: i + 1 })}
                    onPress={() => {
                      land.look.mutate({ roof: i });
                      if (wish) onTry({ style: wish.id, roof: i });
                    }}
                    style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 3, borderColor: mine.roof === i ? colors.text : 'transparent', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c }} />
                  </Pressable>
                ))}
              </View>
            </>
          )}
          <ListGroup>
            {land.kind === 'server' ? <ListRow icon="building" title={t('map.building.make')} subtitle={t('map.building.makeNote')} onPress={onFound} /> : null}
            {placeRows({ t, land, mine, open: homesOn && built, onGo: go, onMove, onLeave: ask })}
          </ListGroup>
        </ScrollView>
      </Sheet>
      {menu}
    </>
  );
}
