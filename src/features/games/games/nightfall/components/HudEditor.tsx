import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';

import { formatNumber, useT, type TKey } from '@/core/i18n';
import { displayText, useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Icon, IconButton, Segmented, Slider, Text, type IconName } from '@/shared/components';
import { confirmAction } from '@/shared/utils';

import {
  CAN_HIDE,
  HUD_ITEMS,
  LAYOUT_PRESETS,
  OPACITY_RANGE,
  PANELS,
  SCALE_RANGE,
  TOP_BUTTONS,
  crowded,
  editButtons,
  editItem,
  movedTo,
  presetLayout,
  resolvePlaces,
  snapTo,
  type HudItem,
  type HudLayout,
  type ItemChange,
  type Place,
} from '../client/layout.ts';
import { useLandscape } from '../client/orientation.ts';
import { useNightfallSettings } from '../client/settingsStore.ts';
import { PAD_ICONS, PadFace, StickFace } from './TouchControls.tsx';
import { useScreenFrame } from './useHudPlaces.ts';

/**
 * The button arrangement screen, as phone shooters have it: the match screen with every button and panel on it. Touch one and drag it
 * (it lines up with the others), set its size and strength, hide what is not needed; with nothing selected the sliders change every button.
 * Three layouts are kept side by side, with ready-made ones for two, three and four fingers, undo and reset. Nothing changes in the game
 * before "save". The panel can be moved and folded away, and fades while something is dragged. Over a match it is a plain view, never a
 * native Modal (see MatchSheet).
 */
const createStyles = (t: Theme) => ({
  root: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden' as const },
  fill: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, width: '100%' as const, height: '100%' as const },
  stage: { backgroundColor: t.colors.photoStage },
  shade: { backgroundColor: t.colors.overlay },
  grid: { position: 'absolute' as const, backgroundColor: t.colors.hudHair },
  guide: { position: 'absolute' as const, backgroundColor: t.colors.primary },
  frame: { position: 'absolute' as const, left: -5, right: -5, top: -5, bottom: -5, borderWidth: 2, borderColor: 'transparent' },
  frameOn: { borderColor: t.colors.primary },
  frameBad: { borderColor: t.colors.danger },
  gone: { position: 'absolute' as const, right: -6, top: -6, width: 20, height: 20, borderRadius: 10, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surface },
  round: { flex: 1, borderRadius: 999, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.overlay, borderWidth: 1, borderColor: t.colors.border },
  sample: { flex: 1, borderRadius: t.radius.md, borderWidth: 1, borderColor: t.colors.borderStrong, backgroundColor: t.colors.overlay, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 2, overflow: 'hidden' as const, paddingHorizontal: 6 },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm },
  light: { color: t.colors.onHud },
  num: { color: t.colors.onHud, ...displayText(t), fontVariant: ['tabular-nums' as const] },
  panel: { position: 'absolute' as const, borderRadius: t.radius.lg, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.borderStrong, paddingHorizontal: t.spacing.md, paddingBottom: t.spacing.sm, gap: 4 },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 2 },
  grip: { flex: 1, flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, height: 44 },
  small: { width: 40, height: 40, alignItems: 'center' as const, justifyContent: 'center' as const },
  sliders: { flexDirection: 'row' as const, gap: t.spacing.lg },
  half: { flex: 1 },
  between: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, gap: t.spacing.sm },
});

const STILL = require('../../../../../../assets/nightfall/hero.jpg') as number;
const TOP_ICONS: Record<(typeof TOP_BUTTONS)[number], IconName> = { pause: 'pause', board: 'list', buy: 'cart-outline', quickBuy: 'flash' };
const isPanel = (id: HudItem): id is (typeof PANELS)[number] => (PANELS as readonly string[]).includes(id);
const isTop = (id: HudItem): id is (typeof TOP_BUTTONS)[number] => (TOP_BUTTONS as readonly string[]).includes(id);

/** What a panel looks like in a match, with sample numbers. */
function PanelSample({ id }: { id: (typeof PANELS)[number] }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const name = <Text variant="caption" style={styles.light} numberOfLines={1} adjustsFontSizeToFit>{t(`nightfall.layout.items.${id}`)}</Text>;
  let body: ReactNode = null;
  if (id === 'map') body = <Icon name="map-outline" size={30} color={colors.onHud} />;
  else if (id === 'score') body = <Text style={styles.num}>{`${formatNumber(4)}   ·   ${formatNumber(3)}`}</Text>;
  else if (id === 'vitals')
    body = (
      <View style={styles.row}>
        <Icon name="add-circle" size={14} color={colors.success} />
        <Text style={styles.num}>{formatNumber(100)}</Text>
        <Icon name="shield" size={14} color={colors.info} />
        <Text style={styles.num}>{formatNumber(100)}</Text>
      </View>
    );
  return (
    <View style={styles.sample}>
      {body}
      {name}
    </View>
  );
}

interface ItemProps {
  id: HudItem;
  place: Place;
  selected: boolean;
  bad: boolean;
  onGrab: (id: HudItem) => void;
  onDrag: (id: HudItem, dx: number, dy: number) => void;
  onDrop: () => void;
}

function EditItem({ id, place: p, selected, bad, onGrab, onDrag, onDrop }: ItemProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const cb = useRef({ onGrab, onDrag, onDrop });
  cb.current = { onGrab, onDrag, onDrop };
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    shouldCancelWhenOutside: false,
    onBegin: () => cb.current.onGrab(id),
    onUpdate: (e) => cb.current.onDrag(id, e.translationX, e.translationY),
    onFinalize: () => cb.current.onDrop(),
  });
  const [w, h] = isPanel(id) ? [p.w / p.scale, p.h / p.scale] : [p.w, p.h];
  const label = t(`nightfall.layout.items.${id}`);
  let face: ReactNode;
  if (id === 'stick') face = <StickFace size={w} />;
  else if (isPanel(id)) face = <PanelSample id={id} />;
  else if (isTop(id)) face = <View style={styles.round}><Icon name={TOP_ICONS[id]} size={Math.round(w / 2)} color={colors.onHud} /></View>;
  else face = <PadFace icon={PAD_ICONS[id]} label={t(`nightfall.controls.${id === 'fire2' ? 'fire' : id}`)} size={w} />;
  return (
    <GestureDetector gesture={pan}>
      <View
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        testID={`layout-${id}`}
        style={{ position: 'absolute', left: p.x - w / 2, top: p.y - h / 2, width: w, height: h, zIndex: selected ? 2 : isPanel(id) ? 0 : 1, transform: isPanel(id) ? [{ scale: p.scale }] : undefined }}
      >
        <View style={{ width: w, height: h, opacity: p.hidden ? 0.25 : p.opacity }}>{face}</View>
        <View pointerEvents="none" style={[styles.frame, { borderRadius: isPanel(id) ? 14 : w / 2 + 5 }, bad && styles.frameBad, selected && styles.frameOn]} />
        {p.hidden ? <View style={styles.gone}><Icon name="eye-off-outline" size={13} tone="secondary" /></View> : null}
      </View>
    </GestureDetector>
  );
}

function MiniSlider({ label, value, range, onChange }: { label: string; value: number; range: readonly [number, number]; onChange: (v: number) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [lo, hi] = range;
  return (
    <View style={styles.half}>
      <View style={styles.between}>
        <Text variant="captionStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{label}</Text>
        <Text variant="caption" tone="secondary">{t('nightfall.stat.percent', { n: Math.round(value * 100) })}</Text>
      </View>
      <Slider value={(value - lo) / (hi - lo)} accessibilityLabel={label} onChange={(k) => onChange(Math.round((lo + k * (hi - lo)) * 20) / 20)} />
    </View>
  );
}

const NUDGES: { key: 'left' | 'up' | 'down' | 'right'; icon: IconName; dx: number; dy: number }[] = [
  { key: 'left', icon: 'chevron-back', dx: -2, dy: 0 },
  { key: 'up', icon: 'chevron-up', dx: 0, dy: -2 },
  { key: 'down', icon: 'chevron-down', dx: 0, dy: 2 },
  { key: 'right', icon: 'chevron-forward', dx: 2, dy: 0 },
];

interface Draft {
  layouts: HudLayout[];
  layout: number;
}

export function HudEditor({ onClose, live = false }: { onClose: () => void; /** Over a running match: the game stays visible behind it. */ live?: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const frame = useScreenFrame();
  const map = useNightfallSettings((s) => s.settings.gameplay.showMinimap);
  const saved = useNightfallSettings((s) => s.settings.controls);
  const update = useNightfallSettings((s) => s.update);

  const [draft, setDraft] = useState<Draft>(() => ({ layouts: saved.layouts, layout: saved.layout }));
  const now = useRef(draft);
  const past = useRef<Draft[]>([]);
  const [steps, setSteps] = useState(0);
  const lastStep = useRef({ tag: '', at: 0 });
  const [picked, setPicked] = useState<HudItem | null>(null);
  const [folded, setFolded] = useState(false);
  const [lines, setLines] = useState<{ x: number | null; y: number | null } | null>(null);
  const [panelAt, setPanelAt] = useState<{ x: number; y: number } | null>(null);
  const [panelH, setPanelH] = useState(230);
  const grab = useRef({ x: 0, y: 0, seq: 0 });
  const panelGrab = useRef({ x: 0, y: 0 });

  const layout = useMemo(() => draft.layouts[draft.layout] ?? {}, [draft]);
  const places = useMemo(() => resolvePlaces(layout, frame, { map }), [layout, frame, map]);
  const bad = useMemo(() => crowded(places), [places]);
  const changed = JSON.stringify(draft) !== JSON.stringify({ layouts: saved.layouts, layout: saved.layout });

  /** Every change goes through here: one undo step per drag, and per slider pulled in one go. */
  const change = (next: Draft, tag: string) => {
    const at = Date.now();
    if (tag !== lastStep.current.tag || at - lastStep.current.at > 900) {
      past.current = [...past.current.slice(-49), now.current];
      setSteps(past.current.length);
    }
    lastStep.current = { tag, at };
    now.current = next;
    setDraft(next);
  };
  const changeLayout = (fn: (l: HudLayout) => HudLayout, tag: string) => {
    const d = now.current;
    change({ ...d, layouts: d.layouts.map((l, i) => (i === d.layout ? fn(l) : l)) }, tag);
  };
  const undo = () => {
    const back = past.current.pop();
    if (!back) return;
    lastStep.current = { tag: '', at: 0 };
    now.current = back;
    setDraft(back);
    setSteps(past.current.length);
  };
  const adjust = (patch: ItemChange, tag: string) => changeLayout((l) => (picked ? editItem(l, picked, patch) : editButtons(l, patch)), `${tag}:${picked ?? ''}`);

  const placesNow = () => resolvePlaces(now.current.layouts[now.current.layout] ?? {}, frame, { map });
  const put = (id: HudItem, x: number, y: number, tag: string) => changeLayout((l) => editItem(l, id, movedTo(id, x, y, frame)), tag);
  const onGrab = (id: HudItem) => {
    const p = placesNow()[id];
    grab.current = { x: p.x, y: p.y, seq: grab.current.seq + 1 };
    setPicked(id);
  };
  const onDrag = (id: HudItem, dx: number, dy: number) => {
    // A finger that only touches to select trembles a little.
    if (!lines && Math.hypot(dx, dy) < 4) return;
    const all = placesNow();
    const p = all[id];
    const inside = (v: number, half: number, size: number) => Math.min(size - half - 2, Math.max(half + 2, v));
    const s = snapTo(id, inside(grab.current.x + dx, p.w / 2, width), inside(grab.current.y + dy, p.h / 2, height), all, frame);
    setLines({ x: s.lineX, y: s.lineY });
    // The time since the last move does not matter: one drag is one step.
    if (lastStep.current.tag === `drag${grab.current.seq}`) lastStep.current.at = Date.now();
    put(id, s.x, s.y, `drag${grab.current.seq}`);
  };

  const save = () => {
    update((s) => ({ ...s, controls: { ...s.controls, ...now.current } }));
    onClose();
  };
  const close = () => {
    if (!changed) return onClose();
    confirmAction({
      title: t('nightfall.layout.leaveTitle'),
      message: t('nightfall.layout.leaveMessage'),
      confirmLabel: t('nightfall.layout.leaveConfirm'),
      cancelLabel: t('nightfall.menu.cancel'),
      destructive: true,
      onConfirm: onClose,
    });
  };

  // The panel opens in the free middle, between the buttons of the left thumb and those of the right one.
  const free = useMemo(() => {
    const p = resolvePlaces({}, frame);
    const [a, b] = p.fire2.x < p.reload.x ? [p.fire2, p.reload] : [p.reload, p.fire2];
    return [a.x + a.w / 2 + 8, b.x - b.w / 2 - 8] as const;
  }, [frame]);
  const panelW = Math.min(folded ? 290 : Math.min(430, Math.max(350, free[1] - free[0])), width - 16);
  const px = Math.min(width - panelW - 4, Math.max(4, panelAt?.x ?? (free[0] + free[1] - panelW) / 2));
  const py = Math.min(height - panelH - 4, Math.max(4, panelAt?.y ?? (height - panelH) / 2));
  const movePanel = usePanGesture({
    runOnJS: true,
    minDistance: 2,
    onBegin: () => {
      panelGrab.current = { x: px, y: py };
    },
    onUpdate: (e) => setPanelAt({ x: panelGrab.current.x + e.translationX, y: panelGrab.current.y + e.translationY }),
  });

  const name = picked ? t(`nightfall.layout.items.${picked}`) : t('nightfall.layout.all');
  const own = layout[picked ?? 'fire'];
  const chosen = picked ? places[picked] : null;
  const small = (icon: IconName, label: string, onPress: () => void, disabled = false) => (
    <Pressable key={label} style={[styles.small, disabled && { opacity: 0.35 }]} disabled={disabled} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}>
      <Icon name={icon} size={20} tone="secondary" />
    </Pressable>
  );
  const cell = height / 8;
  return (
    <GestureHandlerRootView style={styles.root}>
      {live ? null : <Image source={STILL} style={styles.fill} resizeMode="cover" accessibilityElementsHidden importantForAccessibility="no" />}
      <Pressable style={[styles.fill, styles.shade]} onPress={() => setPicked(null)} accessibilityLabel={t('nightfall.layout.all')} />
      <View style={styles.fill} pointerEvents="none">
        {Array.from({ length: Math.floor(width / cell) + 1 }, (_, i) => <View key={`v${i}`} style={[styles.grid, { left: (width / 2) % cell + i * cell, top: 0, bottom: 0, width: StyleSheet.hairlineWidth }]} />)}
        {Array.from({ length: 7 }, (_, i) => <View key={`h${i}`} style={[styles.grid, { top: (i + 1) * cell, left: 0, right: 0, height: StyleSheet.hairlineWidth }]} />)}
      </View>

      {HUD_ITEMS.filter((id) => map || id !== 'map').map((id) => (
        <EditItem key={id} id={id} place={places[id]} selected={picked === id} bad={bad.has(id)} onGrab={onGrab} onDrag={onDrag} onDrop={() => setLines(null)} />
      ))}
      {lines?.x != null ? <View pointerEvents="none" style={[styles.guide, { left: lines.x - 0.5, top: 0, bottom: 0, width: 1 }]} /> : null}
      {lines?.y != null ? <View pointerEvents="none" style={[styles.guide, { top: lines.y - 0.5, left: 0, right: 0, height: 1 }]} /> : null}

      <View style={[styles.panel, { left: px, top: py, width: panelW, zIndex: 3, opacity: lines ? 0.18 : 1 }]} onLayout={(e) => setPanelH(e.nativeEvent.layout.height)}>
        <View style={styles.head}>
          <GestureDetector gesture={movePanel}>
            <View style={styles.grip} accessibilityLabel={t('nightfall.layout.movePanel')}>
              <Icon name="move" size={18} tone="muted" />
              <Text variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit style={{ flexShrink: 1 }}>{folded ? name : t('nightfall.layout.title')}</Text>
            </View>
          </GestureDetector>
          {small('arrow-undo', t('nightfall.layout.undo'), undo, steps === 0)}
          {small(folded ? 'expand' : 'contract', t(folded ? 'nightfall.layout.unfold' : 'nightfall.layout.fold'), () => setFolded((f) => !f))}
          <IconButton variant="ghost" icon="close" label={t('nightfall.layout.close')} onPress={close} />
        </View>
        {folded ? null : (
          <>
            <Segmented
              accessibilityLabel={t('nightfall.layout.slots')}
              options={draft.layouts.map((_, i) => ({ value: String(i), label: t('nightfall.layout.slot', { n: i + 1 }) }))}
              value={String(draft.layout)}
              onChange={(v) => change({ ...now.current, layout: Number(v) }, `slot${v}`)}
            />
            <View style={styles.head}>
              <Text variant="bodyStrong" tone="accent" numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1 }}>{name}</Text>
              {picked && chosen ? NUDGES.map((n) => small(n.icon, t(`nightfall.layout.nudge.${n.key}` satisfies TKey), () => put(picked, chosen.x + n.dx, chosen.y + n.dy, `nudge:${picked}`))) : null}
              {picked && chosen && CAN_HIDE.includes(picked) ? small(chosen.hidden ? 'eye-off-outline' : 'eye-outline', t(chosen.hidden ? 'nightfall.layout.show' : 'nightfall.layout.hide', { item: name }), () => adjust({ hidden: !chosen.hidden }, 'hide')) : null}
              {picked ? small('refresh', t('nightfall.layout.resetItem', { item: name }), () => changeLayout((l) => ({ ...l, [picked]: undefined }), 'one'), !layout[picked]) : null}
              {picked ? null : <View style={{ height: 40 }} />}
            </View>
            <View style={styles.sliders}>
              <MiniSlider label={t('nightfall.layout.size')} value={own?.scale ?? 1} range={SCALE_RANGE} onChange={(v) => adjust({ scale: v }, 'size')} />
              <MiniSlider label={t('nightfall.layout.opacity')} value={own?.opacity ?? 1} range={OPACITY_RANGE} onChange={(v) => adjust({ opacity: v }, 'opacity')} />
            </View>
            <Text variant="caption" tone={bad.size ? 'danger' : 'secondary'} numberOfLines={2}>{t(bad.size ? 'nightfall.layout.crowded' : 'nightfall.layout.hint')}</Text>
            <View style={[styles.row, { gap: 4 }]}>
              {LAYOUT_PRESETS.map((p) => (
                <Pressable
                  key={p}
                  onPress={() => {
                    setPicked(null);
                    changeLayout(() => presetLayout(p), `preset${p}`);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('nightfall.layout.preset')}: ${t(`nightfall.layout.presets.${p}`)}`}
                  style={{ flex: 1, height: 44, borderRadius: 8, borderWidth: 1, borderColor: JSON.stringify(layout) === JSON.stringify(presetLayout(p)) ? colors.primary : colors.borderStrong, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}
                >
                  <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit>{t(`nightfall.layout.presets.${p}`)}</Text>
                </Pressable>
              ))}
              <Button compact icon="checkmark" label={t('nightfall.layout.save')} onPress={save} />
            </View>
          </>
        )}
      </View>
    </GestureHandlerRootView>
  );
}

/** The arrangement screen from the menu: the phone turns to landscape first, as in a match. */
export function LayoutScreen({ onClose }: { onClose: () => void }) {
  const styles = useStyles(createStyles);
  const ready = useLandscape();
  return <View style={[styles.root, styles.stage]}>{ready ? <HudEditor onClose={onClose} /> : null}</View>;
}
