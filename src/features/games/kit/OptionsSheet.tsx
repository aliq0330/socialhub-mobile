import { memo } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';

import { translateDynamic, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { useEconomyLabels, useScopeItems } from '@/features/rewards';
import { Button, Chip, Icon, ListGroup, Segmented, Sheet, Slider, Text, Toggle, type IconName } from '@/shared/components';

import { useCounter } from '../shop/ItemSheet';
import { valueOf } from '../shop/shelf';
import { FPS_LIMITS, ULTRA_GAMES, qualitiesOf, RESOLUTIONS, SPEEDS, type GameOption } from './options';
import { OverSheet } from './OverSheet';
import type { OptionsHandle } from './useGameOptions';

const createStyles = (t: Theme) => ({
  body: { gap: t.spacing.lg, paddingBottom: 24 },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, minHeight: 56, paddingVertical: 8 },
  grow: { flex: 1, minWidth: 0 },
  block: { gap: 8, paddingVertical: 12 },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 },
});

/** Settings every game has unless its kit says they mean nothing there. */
export type CommonOption = 'speed' | 'hints' | 'confirm';

/** Something to do that belongs to the settings of a game (put its buttons somewhere else). */
export interface SheetAction { icon: IconName; label: string; onPress(): void }

function ToggleRow({ icon, title, hint, value, onChange }: { icon: IconName; title: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.row}>
      <Icon name={icon} size={20} tone="secondary" />
      <View style={styles.grow}>
        <Text variant="bodyStrong">{title}</Text>
        {hint ? <Text variant="caption" tone="secondary">{hint}</Text> : null}
      </View>
      <Toggle value={value} onValueChange={onChange} accessibilityLabel={title} />
    </View>
  );
}

function ChoiceRow<T extends string>({ icon, title, hint, options, value, onChange }: { icon: IconName; title: string; hint?: string; options: readonly { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const styles = useStyles(createStyles);
  const { width } = useWindowDimensions();
  // One bar of equal parts, or, when a word would be cut, buttons that go on in the next line.
  const fits = options.length * (Math.max(...options.map((o) => o.label.length)) * 8.5 + 20) <= width - 60;
  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <Icon name={icon} size={20} tone="secondary" />
        <View style={styles.grow}>
          <Text variant="bodyStrong">{title}</Text>
          {hint ? <Text variant="caption" tone="secondary">{hint}</Text> : null}
        </View>
      </View>
      {fits ? <Segmented options={options} value={value} onChange={onChange} accessibilityLabel={title} />
        : <View style={styles.chips} accessibilityLabel={title}>{options.map((o) => <Chip key={o.value} label={o.label} selected={o.value === value} onPress={() => onChange(o.value)} />)}</View>}
    </View>
  );
}

function LevelRow({ icon, title, value, said, onChange }: { icon: IconName; title: string; /** Shown instead of the percentage. */ said?: string; value: number; onChange: (v: number) => void }) {
  const styles = useStyles(createStyles);
  const t = useT();
  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <Icon name={icon} size={20} tone="secondary" />
        <Text variant="bodyStrong" style={styles.grow}>{title}</Text>
        <Text variant="captionStrong" tone="secondary">{said ?? (value <= 0 ? t('arcade.kit.off') : t('arcade.kit.percent', { value: Math.round(value * 100) }))}</Text>
      </View>
      <Slider value={value} onChange={(v) => onChange(v < 0.03 ? 0 : Math.round(v * 100) / 100)} accessibilityLabel={title} />
    </View>
  );
}

/** The looks I own in this game: per slot as choices, and the slots that no free setting of the game has. */
function useOwnedLooks(gameId: string, own: readonly GameOption[]): { slots: string[]; looks: (slot: string) => { value: string; label: string }[] } {
  const labels = useEconomyLabels();
  const mine = (useScopeItems(gameId).data?.items ?? []).filter((i) => i.owned && i.globalSlot === null && i.slot !== 'collection');
  const looks = (slot: string) => mine.filter((i) => i.slot === slot).map((i) => ({ value: valueOf(i), label: labels.item(i.id) }));
  return { slots: [...new Set(mine.map((i) => i.slot))].filter((s) => !own.some((x) => x.key === s)), looks };
}

/** Text of a game's own option; the tests check that every one exists in both languages. */
export const optionText = (gameId: string, key: string): string => translateDynamic(`arcade.${gameId}.options.${key}`);

/** Picture settings: how fine, how sharp, how often. */
export function PictureGroup({ handle }: { handle: OptionsHandle }) {
  const t = useT();
  const { options: o, set } = handle;
  return (
    <ListGroup title={t('arcade.kit.groupPicture')}>
      <ChoiceRow icon="cube" title={t('arcade.kit.quality')} hint={ULTRA_GAMES.has(handle.gameId) ? `${t('arcade.kit.qualityHint')} ${t('arcade.kit.ultraHint')}` : t('arcade.kit.qualityHint')} options={qualitiesOf(handle.gameId).map((v) => ({ value: v, label: t(`arcade.kit.quality_${v}`) }))} value={o.quality} onChange={(quality) => set({ quality })} />
      <ChoiceRow icon="eye" title={t('arcade.kit.resolution')} hint={t('arcade.kit.resolutionHint')} options={RESOLUTIONS.map((v) => ({ value: v, label: v === 'auto' ? t('arcade.kit.quality_auto') : t('arcade.kit.percent', { value: v }) }))} value={o.resolution} onChange={(resolution) => set({ resolution })} />
      <ChoiceRow icon="chart" title={t('arcade.kit.fps')} options={FPS_LIMITS.map((v) => ({ value: v, label: v === 'max' ? t('arcade.kit.fpsMax') : t('arcade.kit.fpsValue', { value: v }) }))} value={o.fps} onChange={(fps) => set({ fps })} />
      <ToggleRow icon="speed" title={t('arcade.kit.showFps')} value={o.showFps} onChange={(showFps) => set({ showFps })} />
    </ListGroup>
  );
}

/** The wide settings page of a game: sound, feel, the game's own choices, picture. Changes count at once and stay on this phone. */
export const OptionsSheet = memo(function OptionsSheet({ gameId, own, is3d, handle, visible, onClose, without = [], inline = false, action, zoom = false }: { zoom?: boolean; inline?: boolean; action?: SheetAction; gameId: string; own: readonly GameOption[]; is3d: boolean; without?: readonly CommonOption[]; handle: OptionsHandle; visible: boolean; onClose: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { height } = useWindowDimensions();
  const { options: o, set, reset } = handle;
  const { slots: extra, looks } = useOwnedLooks(gameId, own);
  const counter = useCounter();
  const Frame = inline ? OverSheet : Sheet;
  return (
    <Frame visible={visible} title={t('arcade.kit.settings')} onClose={onClose}>
      <ScrollView style={inline ? { flexShrink: 1 } : { maxHeight: height * 0.72 }} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {action ? <Button label={action.label} icon={action.icon} variant="secondary" onPress={() => { onClose(); action.onPress(); }} /> : null}
        {own.length > 0 ? (
          <ListGroup title={t('arcade.kit.groupGame')}>
            {own.map((x) =>
              x.kind === 'toggle' ? (
                <ToggleRow key={x.key} icon="sparkles" title={optionText(gameId, x.key)} value={o[x.key] === true} onChange={(v) => set({ [x.key]: v })} />
              ) : (
                <ChoiceRow key={x.key} icon="palette" title={optionText(gameId, x.key)} options={[...x.options.map((v) => ({ value: v, label: optionText(gameId, `${x.key}_${v}`) })), ...looks(x.key)]} value={String(o[x.key])} onChange={(v) => set({ [x.key]: v })} />
              ),
            )}
          </ListGroup>
        ) : null}
        {extra.length > 0 ? (
          <ListGroup title={t('gameShop.fromStore')}>
            {extra.map((slot) => <ChoiceRow key={slot} icon="sparkles" title={counter(gameId, slot).title} options={[{ value: '', label: t('gameShop.standard') }, ...looks(slot)]} value={String(o[slot] ?? '')} onChange={(v) => set({ [slot]: v })} />)}
          </ListGroup>
        ) : null}
        <ListGroup title={t('arcade.kit.groupSound')}>
          <LevelRow icon="music" title={t('arcade.kit.music')} value={o.music} onChange={(music) => set({ music })} />
          <LevelRow icon="headset" title={t('arcade.kit.effects')} value={o.effects} onChange={(effects) => set({ effects })} />
          <ToggleRow icon="pulse" title={t('arcade.kit.haptics')} value={o.haptics} onChange={(haptics) => set({ haptics })} />
        </ListGroup>
        <ListGroup title={t('arcade.kit.groupPlay')}>
          {zoom ? <LevelRow icon="camera" title={t('arcade.kit.zoom')} said={o.zoom < 0.4 ? t('arcade.kit.zoomNear') : o.zoom > 0.6 ? t('arcade.kit.zoomFar') : t('arcade.kit.zoomNormal')} value={o.zoom} onChange={(v) => set({ zoom: Math.abs(v - 0.5) < 0.04 ? 0.5 : Math.max(0, v) })} /> : null}
          {without.includes('speed') ? null : <ChoiceRow icon="flash" title={t('arcade.kit.speed')} options={SPEEDS.map((v) => ({ value: v, label: t(`arcade.kit.speed_${v}`) }))} value={o.speed} onChange={(speed) => set({ speed })} />}
          {without.includes('hints') ? null : <ToggleRow icon="sun" title={t('arcade.kit.hints')} hint={t('arcade.kit.hintsHint')} value={o.hints} onChange={(hints) => set({ hints })} />}
          {without.includes('confirm') ? null : <ToggleRow icon="shield" title={t('arcade.kit.confirm')} hint={t('arcade.kit.confirmHint')} value={o.confirm} onChange={(confirm) => set({ confirm })} />}
          <ToggleRow icon="eye" title={t('arcade.kit.bigText')} value={o.bigText} onChange={(bigText) => set({ bigText })} />
          <ToggleRow icon="pause" title={t('arcade.kit.calmMotion')} hint={t('arcade.kit.calmMotionHint')} value={o.calmMotion} onChange={(calmMotion) => set({ calmMotion })} />
        </ListGroup>
        {is3d ? <PictureGroup handle={handle} /> : null}
        <Button label={t('arcade.kit.reset')} variant="secondary" onPress={reset} />
      </ScrollView>
    </Frame>
  );
});
