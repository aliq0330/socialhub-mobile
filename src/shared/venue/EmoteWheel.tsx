import { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Svg, { Circle, Path } from 'react-native-svg';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Segmented, Text } from '@/shared/components';

import { TABS_WIDTH } from './hudLayout';
import { WHEEL_POP, sliceAngle, slicePath, wheelHit, wheelPoint, type WheelGeometry } from './wheelShape';
import { DANCE_WHEEL, MOVE_WHEEL, REACTION_WHEEL, getEmote } from './emotes';

import { MoveArt, ReactionArt } from './EmoteArt';

type WheelTab = 'emoji' | 'moves' | 'dances';

const PAGES: Readonly<Record<WheelTab, readonly string[]>> = { emoji: REACTION_WHEEL, moves: MOVE_WHEEL, dances: DANCE_WHEEL };
const TAB_LABEL = { emoji: 'multiplayer.emoteWheel.emojiTab', moves: 'multiplayer.emoteWheel.movesTab', dances: 'multiplayer.emoteWheel.dancesTab' } as const;
const itemsOf = (tab: WheelTab): readonly string[] => PAGES[tab];
/** The finger has to travel this far from the button before it counts as a slide, not a tap. */
const DRAG_START_PX = 10;
const ICON_BOX = 56;

/**
 * State and the button gestures of the emote wheel; expressions and moves have a button each. A tap on one opens the wheel and it stays open; pressing it
 * and sliding onto a slice sends on release. Native gesture recogniser, so the left thumb can keep holding the joystick.
 */
export function useEmoteWheel(geometry: WheelGeometry, onPick: (emoteId: string) => void, onlyEmoji = false) {
  const [open, setOpen] = useState(false);
  const [page, setTab] = useState<WheelTab>('emoji');
  // who watches without a body has only the first page
  const tab = onlyEmoji ? 'emoji' : page;
  const [hot, setHot] = useState(-1);
  const live = useRef({ geometry, onPick, tab });
  live.current = { geometry, onPick, tab };
  /** The slide has been over a slice: releasing elsewhere then cancels. */
  const entered = useRef(false);
  /** This touch on the button became a slide: its release must not count as a tap too (it would open the wheel again). */
  const slid = useRef(false);

  const close = useCallback(() => {
    setOpen(false);
    setHot(-1);
  }, []);
  /** The button of a page: opens the wheel there, turns an open wheel to it, and closes it when it shows that page already. Without a page: the one button for all. */
  const toggle = (to?: 'emoji' | 'moves') => {
    if (slid.current) return;
    if (open && (!to || (to === 'emoji') === (tab === 'emoji'))) return close();
    setTab(to ?? 'emoji');
    setOpen(true);
    setHot(-1);
  };
  const choose = useCallback(
    (index: number) => {
      const id = itemsOf(live.current.tab)[index];
      close();
      if (id) live.current.onPick(id);
    },
    [close],
  );
  const sliceUnder = (x: number, y: number) => {
    const g = live.current.geometry;
    const hit = wheelHit(x - g.centreX, y - g.centreY, g.radius, g.inner);
    return hit.kind === 'slice' ? hit.index : -1;
  };

  const slide = (to: 'emoji' | 'moves') => ({
    runOnJS: true as const,
    minDistance: DRAG_START_PX,
    onActivate: () => {
      slid.current = true;
      entered.current = false;
      setTab(to);
      setOpen(true);
    },
    onUpdate: (e: { absoluteX: number; absoluteY: number }) => {
      const index = sliceUnder(e.absoluteX, e.absoluteY);
      if (index >= 0) entered.current = true;
      setHot(index);
    },
    onDeactivate: (e: { absoluteX: number; absoluteY: number; canceled: boolean }) => {
      const index = sliceUnder(e.absoluteX, e.absoluteY);
      if (e.canceled) setHot(-1);
      else if (index >= 0) choose(index);
      else if (entered.current) close();
    },
    onFinalize: () => {
      // after the button's own press event, if the platform still sends one
      setTimeout(() => {
        slid.current = false;
      }, 80);
    },
  });
  const drag = { emoji: usePanGesture(slide('emoji')), moves: usePanGesture(slide('moves')) };

  return { open, tab, setTab, onlyEmoji, hot, setHot, close, toggle, choose, drag };
}

export type EmoteWheelState = ReturnType<typeof useEmoteWheel>;

/**
 * The wheel itself: eight slices, the picked name in the middle, the three pages above. Tap or slide on it; the middle closes it. Only the
 * wheel and its page switch take touches, so the joystick, the buttons and the camera around it keep working.
 */
export function EmoteWheel({ wheel, geometry }: { wheel: EmoteWheelState; geometry: WheelGeometry }) {
  const t = useT();
  const { colors } = useTheme();
  const { radius, inner, centreX, centreY, tabsTop, tabsLeft } = geometry;
  const size = (radius + WHEEL_POP) * 2;
  const mid = size / 2;
  const items = itemsOf(wheel.tab);
  const icon = Math.min(46, Math.round((radius - inner) * 0.5));
  const highlighted = items[wheel.hot];

  const hitAt = (x: number, y: number) => wheelHit(x - mid, y - mid, radius, inner);
  const release = (x: number, y: number) => {
    const hit = hitAt(x, y);
    if (hit.kind === 'slice') wheel.choose(hit.index);
    else wheel.close();
  };
  const show = (x: number, y: number) => {
    const hit = hitAt(x, y);
    wheel.setHot(hit.kind === 'slice' ? hit.index : -1);
  };
  const slide = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onBegin: (e) => show(e.x, e.y),
    onUpdate: (e) => show(e.x, e.y),
    onDeactivate: (e) => {
      if (!e.canceled) release(e.x, e.y);
    },
    onFinalize: () => wheel.setHot(-1),
  });
  const tap = useTapGesture({ runOnJS: true, onActivate: (e) => release(e.x, e.y) });
  const gesture = useCompetingGestures(slide, tap);

  if (!wheel.open) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {wheel.onlyEmoji ? null : <View style={{ position: 'absolute', left: tabsLeft, top: tabsTop, width: TABS_WIDTH }}>
        <Segmented
          options={(['emoji', 'moves', 'dances'] as const).map((value) => ({ value, label: t(TAB_LABEL[value]) }))}
          value={wheel.tab}
          onChange={wheel.setTab}
        />
      </View>}
      <GestureDetector gesture={gesture}>
        <View collapsable={false} style={{ position: 'absolute', left: centreX - mid, top: centreY - mid, width: size, height: size }}>
          <Svg width={size} height={size}>
            <Circle cx={mid} cy={mid} r={radius + 3} fill={colors.hudSoft} />
            {items.map((id, i) => (
              <Path key={id} d={slicePath(mid, mid, radius + (i === wheel.hot ? WHEEL_POP : 0), inner, i)} fill={i === wheel.hot ? colors.primary : colors.hud} stroke={colors.hudHair} strokeWidth={1} />
            ))}
            <Circle cx={mid} cy={mid} r={inner - 4} fill={colors.hud} stroke={colors.primary} strokeWidth={1.5} />
          </Svg>
          {items.map((id, i) => {
            const at = wheelPoint(mid, mid, (radius + inner) / 2, sliceAngle(i));
            return (
              <View
                key={id}
                accessible
                accessibilityRole="button"
                accessibilityLabel={getEmote(id)?.label}
                onAccessibilityTap={() => wheel.choose(i)}
                style={{ position: 'absolute', left: at.x - ICON_BOX / 2, top: at.y - ICON_BOX / 2, width: ICON_BOX, height: ICON_BOX, alignItems: 'center', justifyContent: 'center' }}
              >
                {wheel.tab === 'emoji' ? <ReactionArt id={id} size={icon} /> : <MoveArt id={id} size={icon} color={i === wheel.hot ? colors.onPrimary : colors.onHud} />}
              </View>
            );
          })}
          <View
            accessible
            accessibilityRole="button"
            accessibilityLabel={t('multiplayer.emoteWheel.closeWheel')}
            onAccessibilityTap={wheel.close}
            style={{ position: 'absolute', left: mid - inner + 6, top: mid - inner + 6, width: (inner - 6) * 2, height: (inner - 6) * 2, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: colors.onHud, textAlign: 'center' }}>
              {highlighted ? getEmote(highlighted)?.label : t(TAB_LABEL[wheel.tab])}
            </Text>
            <Text variant="caption" numberOfLines={2} style={{ color: colors.onHud, opacity: 0.7, textAlign: 'center', fontSize: 10, lineHeight: 13 }}>
              {t(highlighted ? 'multiplayer.emoteWheel.release' : 'multiplayer.emoteWheel.close')}
            </Text>
          </View>
        </View>
      </GestureDetector>
    </View>
  );
}
