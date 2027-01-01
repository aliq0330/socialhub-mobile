import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Button, Chip, IconButton, Overlay, Text, type IconName } from '@/shared/components';
import { useScreenArea } from '@/shared/hooks';

import { COLOURS, COLOUR_NAMES, MOST_MARKS, TOOLS, WIDE, drop, grab, haloOf, pull, type Hold, type Mark, type Tool } from '../engine/marks';
import { markColour, type Shot } from '../services/moment';
import { Marks } from './Marks';

const ICONS: Readonly<Record<Tool, IconName>> = { pen: 'pen', rect: 'square-outline', oval: 'ellipse-outline', arrow: 'arrow-up', line: 'minus' };

/** The picture over the whole screen, to draw on: a pen and ready shapes; the last shape can be carried and pulled by its end. */
export function MarkPage({ shot, marks: start, onDone, onClose }: { shot: Shot; marks: readonly Mark[]; onDone(marks: Mark[]): void; onClose(): void }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const area = useScreenArea();
  const [marks, setMarks] = useState<readonly Mark[]>(start);
  const [tool, setTool] = useState<Tool>('rect');
  const [auto, setAuto] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [drawn, setDrawn] = useState<Mark | null>(null);
  const hold = useRef<Hold | null>(null);
  const under = useRef<Mark | null>(null);
  useEffect(() => {
    let there = true;
    void markColour(shot.uri).then((c) => there && setAuto(c));
    return () => { there = false; };
  }, [shot.uri]);
  const colour = chosen ?? auto ?? COLOURS[0];

  const ratio = shot.height / shot.width;
  const width = Math.floor(Math.min(box.width, box.height / ratio));
  const height = Math.floor(width * ratio);
  const high = Math.round(WIDE * ratio);
  const k = width > 0 ? WIDE / width : 1;
  const show = (m: Mark | null) => { under.current = m; setDrawn(m); };
  const gesture = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    maxPointers: 1,
    onBegin: (e) => {
      hold.current = grab(marks, e.x * k, e.y * k);
      show(hold.current.way === 'draw' ? null : hold.current.from);
    },
    onUpdate: (e) => {
      if (hold.current) show(pull(hold.current, tool, colour, e.x * k, e.y * k, high, under.current));
    },
    onFinalize: () => {
      const h = hold.current;
      hold.current = null;
      if (!h) return;
      const made = drop(h, tool, colour, under.current, high);
      show(null);
      if (made) setMarks((all) => [...(h.way === 'draw' ? all.slice(0, MOST_MARKS - 1) : all.slice(0, -1)), made]);
    },
  });
  const held = drawn && hold.current?.way !== 'draw';
  const seen = drawn ? [...(held ? marks.slice(0, -1) : marks), drawn] : marks;
  const last = seen[seen.length - 1];
  const pick = (c: string | null) => {
    setChosen(c);
    // the last shape takes the new colour: one sees at once what it looks like
    const to = c ?? auto;
    if (to && marks.length > 0) setMarks((all) => [...all.slice(0, -1), { ...all[all.length - 1]!, c: to }]);
  };
  const wide = area.width > area.height;
  const dots: { key: string; c: string; on: boolean; label: string; press(): void }[] = COLOURS.map((c, i) => ({ key: c, c, on: chosen === c, label: t(`bugs.colours.${COLOUR_NAMES[i]!}`), press: () => pick(c) }));

  return (
    <Overlay live onClose={onClose}>
      <View onLayout={area.onLayout} style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 12), paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <IconButton icon="close" label={t('common.shared.cancel')} onPress={onClose} />
          <Text variant="heading" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }} accessibilityRole="header">{t('bugs.mark.title')}</Text>
          <IconButton icon="reset" label={t('bugs.mark.undo')} disabled={marks.length === 0} onPress={() => setMarks((all) => all.slice(0, -1))} />
        </View>
        <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column', gap: 12 }}>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} onLayout={(e) => setBox(e.nativeEvent.layout)}>
            {width > 0 ? (
              <GestureDetector gesture={gesture}>
                <View collapsable={false} accessible accessibilityRole="image" accessibilityLabel={t('bugs.mark.picture')} style={{ width, height, borderRadius: radius.md, overflow: 'hidden', direction: 'ltr', backgroundColor: colors.surface }}>
                  <Image source={{ uri: shot.uri }} style={{ width, height }} resizeMode="stretch" accessibilityIgnoresInvertColors />
                  <Marks marks={seen} width={width} height={height} />
                  {last && last.k !== 'pen' ? (
                    <Svg width={width} height={height} viewBox={`0 0 ${WIDE} ${high}`} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
                      <Circle cx={last.p[2]} cy={last.p[3]} r={24} fill={last.c} stroke={haloOf(last.c)} strokeWidth={7} />
                    </Svg>
                  ) : null}
                </View>
              </GestureDetector>
            ) : null}
          </View>
          <View style={wide ? { width: 280 } : null}>
            <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 12 }} showsVerticalScrollIndicator={false}>
              <View accessibilityRole="radiogroup" accessibilityLabel={t('bugs.mark.tools')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
                {TOOLS.map((x) => <Chip key={x} icon={ICONS[x]} label={t(`bugs.mark.${x}`)} selected={tool === x} onPress={() => setTool(x)} />)}
              </View>
              <View accessibilityRole="radiogroup" accessibilityLabel={t('bugs.mark.colours')} style={{ flexDirection: 'row', justifyContent: 'center', gap: 4 }}>
                {[{ key: 'auto', c: auto ?? colors.surface, on: chosen === null, label: t('bugs.mark.auto'), press: () => pick(null) }, ...dots].map((d) => (
                  <Pressable key={d.key} accessibilityRole="radio" accessibilityState={{ selected: d.on }} accessibilityLabel={d.label} onPress={d.press}
                    style={{ flex: 1, maxWidth: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <View style={{ width: d.on ? 38 : 32, height: d.on ? 38 : 32, borderRadius: 19, backgroundColor: d.c, borderWidth: d.on ? 3 : 1.5, borderColor: d.on ? colors.text : colors.border, alignItems: 'center', justifyContent: 'center' }}>
                      {d.key === 'auto' ? <Text variant="overline" maxFontSizeMultiplier={1} style={{ fontSize: 10, lineHeight: 12, letterSpacing: 0, color: auto ? haloOf(auto) : colors.text }}>{t('bugs.mark.autoShort')}</Text> : null}
                    </View>
                  </Pressable>
                ))}
              </View>
              <Button label={t('bugs.mark.done')} icon="check" fullWidth onPress={() => onDone([...marks])} />
            </ScrollView>
          </View>
        </View>
      </View>
    </Overlay>
  );
}
