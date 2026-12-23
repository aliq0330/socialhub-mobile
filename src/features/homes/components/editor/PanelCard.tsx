import { memo, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, useReducedMotion } from 'react-native-reanimated';

import { useLanguage, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { GlassSurface, Icon, IconButton, Text, type IconName } from '@/shared/components';

import type { Panel, Tool } from '../../editor/editorState';
import { areaName, finishName, openingName, pieceName, roomName, wallName } from '../../names';

const createStyles = (t: Theme) => ({
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, paddingLeft: 18, paddingRight: 8, paddingTop: 8, paddingBottom: 6 },
  title: { flex: 1, minWidth: 0 },
  field: { marginLeft: -6 },
  bar: { flexDirection: 'row' as const, padding: 6, gap: 2 },
  tab: { flex: 1, minWidth: 0, height: 52, borderRadius: 18, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 3 },
  tabOn: { backgroundColor: t.colors.primary },
  tabText: { fontSize: 10, lineHeight: 13 },
  pressed: { opacity: 0.6 },
  hint: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, paddingLeft: 18, paddingRight: 8, paddingVertical: 8 },
  hintText: { flex: 1, minWidth: 0, gap: 1 },
});

/** A glass card above the toolbar. */
export function PanelCard({ title, head, height, maxHeight, scroll, onClose, children }: { title: string; head?: ReactNode; height?: number; maxHeight?: number; scroll?: boolean; onClose: () => void; children: ReactNode }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const still = useReducedMotion();
  return (
    <Animated.View entering={still ? undefined : FadeInDown.duration(180)} exiting={still ? undefined : FadeOutDown.duration(120)}>
      <GlassSurface role="sheet" radius={28} floating contentStyle={{ height, maxHeight }}>
        <View style={styles.head}>
          {head ? (
            <View style={[styles.title, styles.field]}>{head}</View>
          ) : (
            <Text variant="heading" style={styles.title} numberOfLines={1} accessibilityRole="header">
              {title}
            </Text>
          )}
          <IconButton icon="close" variant="ghost" size={40} label={t('common.shared.close')} onPress={onClose} />
        </View>
        {scroll ? <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView> : children}
      </GlassSurface>
    </Animated.View>
  );
}

const ICONS: Record<Panel, IconName> = { build: 'brick', furnish: 'sofa', material: 'roller', light: 'sun', world: 'tree' };
const PANELS = Object.keys(ICONS) as Panel[];

/** Construction, furniture, materials, light, surroundings. */
function ToolbarBase({ panel, onPanel }: { panel: Panel | null; onPanel: (p: Panel | null) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <GlassSurface role="bar" radius={24} floating contentStyle={styles.bar}>
      {PANELS.map((p) => {
        const on = p === panel;
        const color = on ? colors.onPrimary : colors.text;
        return (
          <Pressable key={p} accessibilityRole="button" accessibilityLabel={t(`homes.panel.${p}`)} accessibilityState={{ selected: on }} onPress={() => onPanel(on ? null : p)} style={({ pressed }) => [styles.tab, on && styles.tabOn, pressed && styles.pressed]}>
            <Icon name={ICONS[p]} size={22} color={color} />
            <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.tabText, { color }]}>
              {t(`homes.panel.${p}`)}
            </Text>
          </Pressable>
        );
      })}
    </GlassSurface>
  );
}

/** What the finger does now, and the way back to choosing things. */
export function ToolHint({ tool, onDone }: { tool: Tool; onDone: () => void }) {
  const t = useT();
  useLanguage();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const name = tool.t === 'wall' ? wallName(tool.k) : tool.t === 'room' ? roomName(tool.use) : tool.t === 'area' ? areaName(tool.k) : tool.t === 'opening' ? openingName(tool.k) : tool.t === 'piece' ? pieceName(tool.k) : tool.t === 'paint' ? finishName(tool.f.s) : t('homes.build.stairs');
  return (
    <GlassSurface role="bar" radius={22} floating contentStyle={styles.hint}>
      <Icon name={tool.t === 'paint' ? 'roller' : 'pen'} size={20} color={colors.text} />
      <View style={styles.hintText}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {name}
        </Text>
        <Text variant="caption" tone="secondary" numberOfLines={2}>
          {t(`homes.hint.${tool.t}`)}
        </Text>
      </View>
      <IconButton icon="check" variant="solid" size={40} label={t('homes.editor.done')} onPress={onDone} />
    </GlassSurface>
  );
}
export const Toolbar = memo(ToolbarBase);
