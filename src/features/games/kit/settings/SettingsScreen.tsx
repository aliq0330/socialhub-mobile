import { memo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { LeftToRight, displayText, useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { useVoiceAside } from '@/features/voice';
import { Button, Icon, Overlay, Text } from '@/shared/components';

import { TABS, type SettingRow, type SettingTabs, type TabId } from './tabs';

const createStyles = (t: Theme) => ({
  root: { ...StyleSheet.absoluteFill, backgroundColor: withAlpha(t.colors.background, 0.95) },
  body: { flex: 1, width: '100%' as const, maxWidth: 900, alignSelf: 'center' as const },
  head: { gap: 8, paddingBottom: 4 },
  title: { ...displayText(t), color: t.colors.text, fontSize: 24, lineHeight: 32 },
  tabs: { flexGrow: 1, justifyContent: 'space-between' as const, gap: 4 },
  tab: { minHeight: 48, paddingHorizontal: 8, alignItems: 'center' as const, justifyContent: 'center' as const, borderBottomWidth: 5, borderBottomColor: 'transparent', flexGrow: 1 },
  tabText: { fontFamily: t.typography.heading.fontFamily, fontSize: 16, lineHeight: 22 },
  line: { height: 1, backgroundColor: t.colors.border },
  rows: { gap: 8, paddingVertical: 12 },
  wide: { flexDirection: 'row' as const, flexWrap: 'wrap' as const },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, minHeight: 58, paddingVertical: 7, paddingLeft: 14, paddingRight: 6, borderRadius: 14, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border },
  grow: { flex: 1, minWidth: 0 },
  step: { flexDirection: 'row' as const, alignItems: 'center' as const, width: 188 },
  arrow: { width: 44, height: 44, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surfaceRaised },
  value: { flex: 1, minWidth: 0, alignItems: 'center' as const, gap: 4, paddingHorizontal: 4 },
  bar: { width: '86%' as const, height: 4, borderRadius: 2, overflow: 'hidden' as const, backgroundColor: withAlpha(t.colors.text, 0.18) },
  fill: { height: '100%' as const, backgroundColor: t.colors.primaryInk },
  foot: { flexDirection: 'row' as const, gap: 10, paddingTop: 10 },
});

const STEP = 0.1;
const tenth = (v: number): number => Math.round(Math.min(1, Math.max(0, v)) * 10) / 10;

/** Name at the left, ‹ value › at the right: the same row for a choice, a switch and a volume. */
const Row = memo(function Row({ row, half }: { row: SettingRow; half: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  let [value, back, on]: [string, (() => void) | null, (() => void) | null] = ['', null, null];
  if (row.kind === 'pick') {
    const at = Math.max(0, row.options.findIndex((o) => o.value === row.value));
    const go = (d: number) => () => row.onChange(row.options[(at + d + row.options.length) % row.options.length]!.value);
    [value, back, on] = [row.options[at]?.label ?? '', go(-1), go(1)];
  } else if (row.kind === 'toggle') {
    const turn = () => row.onChange(!row.value);
    [value, back, on] = [t(row.value ? 'arcade.kit.on' : 'arcade.kit.off'), turn, turn];
  } else if (row.kind === 'level') {
    value = row.said ?? (row.value <= 0 ? t('arcade.kit.off') : t('arcade.kit.percent', { value: Math.round(row.value * 100) }));
    // a value between two steps (from the slider of an older version) goes to the next step
    back = row.value > 0 ? () => row.onChange(tenth(Math.ceil(row.value * 10 - 0.01) / 10 - STEP)) : null;
    on = row.value < 1 ? () => row.onChange(tenth(Math.floor(row.value * 10 + 0.01) / 10 + STEP)) : null;
  }
  const arrow = (icon: 'chevron-back' | 'chevron-forward', press: (() => void) | null, label: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !press }} disabled={!press} onPress={press ?? undefined} style={({ pressed }) => [styles.arrow, { opacity: press ? (pressed ? 0.6 : 1) : 0.35 }]}>
      <Icon name={icon} size={22} color={colors.text} />
    </Pressable>
  );
  return (
    <View style={[styles.row, half ? { width: '49.2%' } : null]}>
      <View style={styles.grow}>
        <Text variant="bodyStrong">{row.title}</Text>
        {row.hint ? <Text variant="caption" tone="secondary">{row.hint}</Text> : null}
      </View>
      {row.kind === 'act' ? <Button label={row.label} icon={row.icon} variant="secondary" compact onPress={row.onPress} /> : (
        <View style={styles.step}>
          {arrow('chevron-back', back, t('arcade.kit.prevOf', { name: row.title }))}
          <View style={styles.value} accessible accessibilityLabel={`${row.title}: ${value}`} accessibilityLiveRegion="polite">
            <Text variant="bodyStrong" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: colors.primaryInk, textAlign: 'center', fontSize: 15, lineHeight: 19 }}>{value}</Text>
            {row.kind === 'level' ? <View style={styles.bar}><View style={[styles.fill, { width: `${Math.round(row.value * 100)}%` }]} /></View> : null}
          </View>
          {arrow('chevron-forward', on, t('arcade.kit.nextOf', { name: row.title }))}
        </View>
      )}
    </View>
  );
});

export interface SettingsProps {
  visible: boolean;
  tabs: SettingTabs;
  /** Opened on this page. */
  first?: TabId;
  onClose(): void;
  onReset(): void;
  /** A view over the match, never a window of its own: on iOS that window may turn a screen that is locked on its side (docs/GAME-KIT.md). */
  inline?: boolean;
}

const NAMES = { sound: 'arcade.kit.tabSound', picture: 'arcade.kit.tabPicture', play: 'arcade.kit.tabPlay', game: 'arcade.kit.tabGame', keys: 'arcade.kit.tabKeys' } as const;

/** The one settings screen of all games, in the colours and the typeface of the game it belongs to. Every change counts at once. */
export function SettingsScreen({ visible, inline = false, ...rest }: SettingsProps) {
  if (!visible) return null;
  // the settings belong to a match, which stays left to right in every language
  if (inline) return <Page {...rest} />;
  return <Overlay live onClose={rest.onClose}><LeftToRight><Page {...rest} /></LeftToRight></Overlay>;
}

function Page({ tabs, first, onClose, onReset }: Omit<SettingsProps, 'visible' | 'inline'>) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  useVoiceAside(true);
  const there = TABS.filter((id) => (tabs[id]?.length ?? 0) > 0);
  const [chosen, setChosen] = useState<TabId>(first ?? 'sound');
  const tab = there.includes(chosen) ? chosen : there[0];
  const two = width > height && width >= 660;
  const edge = Math.max(insets.left, insets.right, 14);
  return (
    <View style={[styles.root, { paddingHorizontal: edge, paddingTop: Math.max(insets.top, 10), paddingBottom: Math.max(insets.bottom, 12) }]} accessibilityViewIsModal>
      <View style={styles.body}>
        <View style={[styles.head, two ? { flexDirection: 'row', alignItems: 'center', gap: 20 } : null]}>
          <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">{t('arcade.kit.settings')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={two ? { flex: 1 } : { flexGrow: 0 }} contentContainerStyle={styles.tabs} accessibilityRole="tablist">
            {there.map((id) => (
              <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: id === tab }} onPress={() => setChosen(id)} style={[styles.tab, id === tab ? { borderBottomColor: colors.primaryInk } : null]}>
                <Text maxFontSizeMultiplier={1.3} style={[styles.tabText, { color: id === tab ? colors.text : colors.textSecondary }]}>{t(NAMES[id])}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
        <View style={styles.line} />
        <ScrollView key={tab} style={{ flex: 1 }} contentContainerStyle={[styles.rows, two ? styles.wide : null]} showsVerticalScrollIndicator={false}>
          {(tab ? tabs[tab] ?? [] : []).map((r) => <Row key={r.key} row={r} half={two} />)}
        </ScrollView>
        <View style={styles.foot}>
          <View style={{ flex: 1 }}><Button label={t('arcade.kit.resetShort')} variant="secondary" fullWidth onPress={onReset} /></View>
          <View style={{ flex: 1.4 }}><Button label={t('arcade.kit.backToGame')} fullWidth onPress={onClose} /></View>
        </View>
      </View>
    </View>
  );
}
