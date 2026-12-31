import { useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { translateDynamic, useT } from '@/core/i18n';
import { LeftToRight, useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { useVoiceAside } from '@/features/voice';
import { Button, Icon, IconButton, Overlay, Text, type IconName } from '@/shared/components';

import { STICK, dropped, resized, type KeyPlan, type Rect } from '../arena/keys';
import { useKeyPlaces } from '../arena/useKeyPlaces';
import type { GameOptions } from '../options';

const createStyles = (t: Theme) => ({
  root: { ...StyleSheet.absoluteFill, backgroundColor: withAlpha(t.colors.background, 0.72) },
  field: { position: 'absolute' as const, borderWidth: 1.5, borderStyle: 'dashed' as const, borderColor: withAlpha(t.colors.text, 0.3), borderRadius: 18 },
  bar: { position: 'absolute' as const, left: 0, right: 0, alignItems: 'center' as const },
  card: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 8, paddingHorizontal: 12, paddingVertical: 7, maxWidth: 760, borderRadius: 18, borderWidth: 1.5, borderColor: t.colors.border, backgroundColor: t.colors.surface },
  key: { position: 'absolute' as const, alignItems: 'center' as const, justifyContent: 'center' as const, overflow: 'hidden' as const, borderWidth: 2.5, backgroundColor: withAlpha(t.colors.surfaceRaised, 0.95) },
  word: { fontSize: 12, lineHeight: 15, color: t.colors.text, textAlign: 'center' as const },
  knob: { borderRadius: 999, backgroundColor: withAlpha(t.colors.primary, 0.92) },
});

/** One key while the player arranges them: touched it is the chosen one, held it follows the finger. */
function LooseKey({ rect, label, icon, stick, chosen, onChoose, onDrop }: { rect: Rect; label: string; icon: IconName; stick: boolean; chosen: boolean; onChoose(): void; onDrop(dx: number, dy: number): void }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [off, setOff] = useState<{ x: number; y: number } | null>(null);
  const now = useRef({ onChoose, onDrop, dx: 0, dy: 0, held: false });
  now.current = { ...now.current, onChoose, onDrop };
  const pan = usePanGesture({
    runOnJS: true, minDistance: 0, shouldCancelWhenOutside: false,
    onBegin: () => { Object.assign(now.current, { dx: 0, dy: 0, held: true }); now.current.onChoose(); setOff({ x: 0, y: 0 }); },
    onUpdate: (e) => { if (!now.current.held) return; now.current.dx = e.translationX; now.current.dy = e.translationY; setOff({ x: e.translationX, y: e.translationY }); },
    onFinalize: () => {
      const { held, dx, dy } = now.current;
      now.current.held = false;
      setOff(null);
      if (held && Math.abs(dx) + Math.abs(dy) > 4) now.current.onDrop(dx, dy);
    },
  });
  const { w, h } = rect;
  const low = Math.min(w, h);
  return (
    <GestureDetector gesture={pan}>
      <View
        accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: chosen }} hitSlop={low < 40 ? 14 : 0} collapsable={false}
        style={[styles.key, { left: rect.x, top: rect.y, width: w, height: h, borderRadius: stick ? w / 2 : low * 0.34, borderColor: chosen ? colors.primaryInk : withAlpha(colors.text, 0.5), zIndex: off ? 5 : 0, transform: [{ translateX: off?.x ?? 0 }, { translateY: off?.y ?? 0 }, { scale: off ? 1.06 : 1 }] }]}
      >
        {stick ? <View style={[styles.knob, { width: w * 0.42, height: w * 0.42 }]} /> : low < 26 ? null : <Icon name={icon} size={Math.round(low * 0.4)} color={colors.text} />}
        {stick || low < 52 || icon === 'chevron-back' || icon === 'chevron-forward' ? null : <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1} style={[styles.word, { maxWidth: w - 8 }]}>{label}</Text>}
      </View>
    </GestureDetector>
  );
}

interface Props { gameId: string; plan: KeyPlan; options: GameOptions; onSwap(on: boolean): void; onClose(): void; /** The part of the screen the game has, when it is not all of it. */ inline: boolean }

/** Over the match (or the waiting room): every key where it stands, to be pulled somewhere else, made larger or smaller. Kept at once, for this way of holding the phone. */
export function KeyEditor(props: Props) {
  if (props.inline) return <Editor {...props} />;
  return <Overlay live onClose={props.onClose}><LeftToRight><Editor {...props} /></LeftToRight></Overlay>;
}

function Editor({ gameId, plan, options, onSwap, onClose }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  useVoiceAside(true);
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const screen = box ?? window;
  const desk = useKeyPlaces(gameId, plan, screen, insets, options);
  const { ground: g, places, at } = desk;
  const [picked, setPicked] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const chosen = picked && at[picked] ? picked : null;
  const size = (way: 1 | -1) => () => {
    if (!chosen) return;
    const next = resized(g, places, chosen, way);
    setFull(next === null && way === 1);
    if (next) desk.move(next);
  };
  const name = (id: string) => (id === STICK ? t('arcade.kit.stick') : translateDynamic(g.keys.find((k) => k.id === id)!.name));
  return (
    <GestureHandlerRootView style={styles.root} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setBox((b) => (b?.width === width && b.height === height ? b : { width, height })); }}>
      <View style={[styles.field, { left: g.field.x - 6, top: g.field.y - 6, width: g.field.w + 12, height: g.field.h + 12 }]} pointerEvents="none" />
      {g.ids.map((id) => (
        <LooseKey
          key={id} rect={at[id]!} label={name(id)} stick={id === STICK} icon={(g.keys.find((k) => k.id === id)?.icon ?? 'move-outline') as IconName} chosen={chosen === id}
          onChoose={() => { setPicked(id); setFull(false); }} onDrop={(dx, dy) => desk.move(dropped(g, places, id, places[id]![0] + dx, places[id]![1] + dy))}
        />
      ))}
      <View style={[styles.bar, g.wide || g.plan.field ? { top: Math.max(insets.top, 6), paddingHorizontal: Math.max(insets.left, insets.right, 14) } : { top: insets.top + 6, paddingHorizontal: 14 }]} pointerEvents="box-none">
        <View style={styles.card} accessibilityLiveRegion="polite">
          <Text variant="caption" style={{ flexGrow: 1, flexShrink: 1, flexBasis: 220 }}>{full ? t('arcade.kit.arrangeRoom') : chosen ? `${name(chosen)} · ${t('arcade.kit.percent', { value: Math.round(places[chosen]![2] * 100) })}` : t('arcade.kit.arrangeHint')}</Text>
          <IconButton icon="remove" label={t('arcade.kit.keySmaller')} disabled={!chosen} onPress={size(-1)} />
          <IconButton icon="add" label={t('arcade.kit.keyBigger')} disabled={!chosen} onPress={size(1)} />
          <IconButton icon="swap-horizontal" label={t('arcade.kit.swap')} onPress={() => onSwap(options.swap !== true)} />
          <Button label={t('arcade.kit.resetShort')} variant="secondary" compact onPress={() => { setFull(false); desk.reset(); }} />
          <Button label={t('arcade.kit.done')} compact onPress={onClose} />
        </View>
      </View>
    </GestureHandlerRootView>
  );
}
