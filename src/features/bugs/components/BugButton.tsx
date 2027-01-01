import { usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';

import { useLanguage, useT } from '@/core/i18n';
import { useIsModuleAvailable } from '@/core/modules';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useScreenArea } from '@/shared/hooks';

import { SIZE, heldAt, isPlaying, placeOf, spotAt, type Spot } from '../engine/spot';
import type { BugInfo } from '../engine/types';
import { useBugUser } from '../hooks/useBugs';
import { pageNow } from '../page';
import { collect, momentNow, photograph, type Shot } from '../services/moment';
import { useBugButton } from '../store';
import { BugSheet } from './BugSheet';

const createStyles = (t: Theme) => ({
  // above every page and its bars; itself it takes no touch
  ground: { ...StyleSheet.absoluteFill, zIndex: 900, direction: 'ltr' as const },
  button: { position: 'absolute' as const, left: 0, top: 0, width: SIZE, height: SIZE },
  round: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.pad.body, borderWidth: 2, borderColor: t.colors.pad.knobEdge, shadowColor: t.colors.pad.edge, shadowOpacity: 0.5, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  flash: { ...StyleSheet.absoluteFill, zIndex: 901, backgroundColor: t.colors.pad.ink, opacity: 0.75 },
});

/** The beetle: white legs, the app's lime body. */
function Beetle() {
  const { pad } = useTheme().colors;
  return (
    <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <Path d="M8.5 7.5a3.5 3.5 0 0 1 7 0M9 4L7.5 2.500M15 4l1.5-1.500M7 11L3.5 9M7 14.500H3M7.500 17.500L4.500 20M17 11l3.500-2M17 14.500h4M16.500 17.500l3 2.500" stroke={pad.ink} strokeWidth={2} />
      <Rect x={7} y={7.5} width={10} height={13} rx={5} fill={pad.lime} stroke={pad.lime} strokeWidth={2} />
      <Path d="M12 11v9" stroke={pad.limeInk} strokeWidth={2} />
    </Svg>
  );
}

/** The floating button: dragged anywhere, it leans on the nearer edge when let go; a tap takes the picture and opens the report. */
function Button() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { isDark } = useTheme();
  const language = useLanguage();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const area = useScreenArea();
  const playing = isPlaying(usePathname());
  const spot = useBugButton((s) => s.spot);
  const busy = useBugButton((s) => s.busy);
  const [held, setHeld] = useState<{ x: number; y: number } | null>(null);
  const [flash, setFlash] = useState(false);
  const [report, setReport] = useState<{ shot: Shot | null; route: string; info: Promise<BugInfo> } | null>(null);
  const room = { width: area.width, height: area.height, top: insets.top, bottom: insets.bottom, left: insets.left, right: insets.right };
  const at = placeOf(spot, room);
  const dragged = useRef(0);
  const mine = useRef(false);
  const there = useRef(true);
  const free = () => {
    mine.current = false;
    useBugButton.setState({ busy: false });
  };
  // the page it stands on may close while a report is open
  useEffect(() => {
    there.current = true;
    return () => {
      there.current = false;
      if (mine.current) useBugButton.setState({ busy: false });
    };
  }, []);

  const put = (to: Spot) => useBugButton.setState({ spot: to });
  // measured from where the finger came down: the way until the drag is recognised counts too
  const from = useRef({ x: 0, y: 0 });
  const under = (e: { absoluteX: number; absoluteY: number }) => heldAt(from.current.x + e.absoluteX, from.current.y + e.absoluteY, room);
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 6,
    onBegin: (e) => { from.current = { x: at.x - e.absoluteX, y: at.y - e.absoluteY }; },
    onActivate: () => {
      dragged.current = Infinity;
    },
    onUpdate: (e) => setHeld(under(e)),
    onDeactivate: (e) => {
      const p = under(e);
      put(spotAt(p.x, p.y, room));
    },
    onFinalize: () => {
      // a browser still reports the click that ends a drag
      dragged.current = dragged.current === Infinity ? Date.now() : dragged.current;
      setHeld(null);
    },
  });

  const press = async () => {
    if (Date.now() - dragged.current < 350 || dragged.current === Infinity || useBugButton.getState().busy) return;
    const now = momentNow(pageNow());
    mine.current = true;
    useBugButton.setState({ busy: true });
    const shot = await photograph({ width: area.width, height: area.height }).catch(() => null);
    if (!there.current) return;
    setFlash(shot !== null);
    setTimeout(() => there.current && setFlash(false), 140);
    setReport({ shot, route: now.page.route, info: collect(now, screen, { language, theme: isDark ? 'dark' : 'light' }) });
  };

  const { x, y } = held ?? at;
  return (
    <>
      <View onLayout={area.onLayout} pointerEvents="box-none" style={styles.ground}>
        {busy ? null : (
          <GestureDetector gesture={pan}>
            <View collapsable={false} style={[styles.button, { transform: [{ translateX: x }, { translateY: y }, { scale: held ? 1.12 : 1 }], opacity: playing && !held ? 0.5 : 1 }]}>
              <Pressable
                accessibilityRole="button" accessibilityLabel={t('bugs.button.label')} accessibilityHint={t('bugs.button.hint')} onPress={() => void press()} style={styles.round}
                accessibilityActions={[{ name: 'move', label: t('bugs.button.move') }]} onAccessibilityAction={() => put({ side: spot.side === 'left' ? 'right' : 'left', down: spot.down })}
              >
                <Beetle />
              </Pressable>
            </View>
          </GestureDetector>
        )}
      </View>
      {flash ? <View pointerEvents="none" style={styles.flash} /> : null}
      {report ? <BugSheet {...report} onClose={() => { setReport(null); free(); }} /> : null}
    </>
  );
}

/** On every page of somebody who is signed in, until they switch it off. Also inside every sheet, which is a window of its own (`setWindowOverlay`). */
export function BugButton() {
  const shown = useBugButton((s) => s.shown);
  const on = useIsModuleAvailable('bugs');
  const { live } = useBugUser();
  return shown && on && live ? <Button /> : null;
}
