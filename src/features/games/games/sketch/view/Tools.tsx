import { Pressable, ScrollView, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Icon, type IconName } from '@/shared/components';

import { CRAYONS, WIDTHS } from './ink';

export type Tool = 'pen' | 'fill' | 'erase';

/** One wax crayon standing in the box; the chosen one is pulled out. */
function Crayon({ color, chosen, label, onPress }: { color: string; chosen: boolean; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: chosen }} onPress={onPress} hitSlop={{ top: 6, bottom: 6 }} style={{ width: 34, height: 58, transform: [{ translateY: chosen ? 0 : 12 }] }}>
      <Svg width={34} height={64} viewBox="0 0 34 64">
        <Path d="M11 16L15 4Q17 1 19 4L23 16Z" fill={color} stroke={colors.borderStrong} strokeWidth={1.2} />
        <Rect x={5} y={16} width={24} height={52} rx={3} fill={color} stroke={colors.borderStrong} strokeWidth={1.2} />
        <Path d="M5 24H29M5 28H29" stroke="#000000" strokeOpacity={0.28} strokeWidth={1.6} />
        <Rect x={8} y={18} width={4} height={46} rx={2} fill="#FFFFFF" fillOpacity={0.35} />
      </Svg>
    </Pressable>
  );
}

function Round({ icon, label, on, disabled, onPress }: { icon: IconName; label: string; on?: boolean; disabled?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on === true, disabled: disabled === true }} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ width: 42, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.primary : colors.surface, borderWidth: 1.5, borderColor: on ? colors.primary : colors.border, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 })}>
      <Icon name={icon} size={21} color={on ? colors.onPrimary : colors.text} />
    </Pressable>
  );
}

/** The box of crayons and what you can do with them. */
export function Tools({ color, width, tool, left, canUndo, onColor, onWidth, onTool, onUndo, onClear }: {
  color: number; width: number; tool: Tool; left: boolean; canUndo: boolean; onColor(i: number): void; onWidth(i: number): void; onTool(t: Tool): void; onUndo(): void; onClear(): void;
}) {
  const t = useT();
  const { colors, radius } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: left ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
        <Round icon="pencil" label={t('arcade.sketch.pen')} on={tool === 'pen'} onPress={() => onTool('pen')} />
        <Round icon="color-fill" label={t('arcade.sketch.fill')} on={tool === 'fill'} onPress={() => onTool('fill')} />
        <Round icon="bandage-outline" label={t('arcade.sketch.eraser')} on={tool === 'erase'} onPress={() => onTool('erase')} />
        <View style={{ flexDirection: 'row', alignItems: 'center', height: 44, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 2 }}>
          {WIDTHS.map((w, i) => (
            <Pressable key={w} accessibilityRole="button" accessibilityLabel={t('arcade.sketch.width', { n: i + 1 })} accessibilityState={{ selected: i === width }} onPress={() => onWidth(i)} hitSlop={{ top: 4, bottom: 4 }} style={{ width: 27, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: i === width ? colors.primarySoft : undefined }}>
              <View style={{ width: 5 + i * 5, height: 5 + i * 5, borderRadius: 12, backgroundColor: i === width ? colors.primaryInk : colors.textMuted }} />
            </Pressable>
          ))}
        </View>
        <Round icon="arrow-undo" label={t('arcade.sketch.undo')} disabled={!canUndo} onPress={onUndo} />
        <Round icon="trash-outline" label={t('arcade.sketch.clear')} disabled={!canUndo} onPress={onClear} />
      </View>
      <View style={{ borderRadius: radius.lg, backgroundColor: colors.text, paddingHorizontal: 6, overflow: 'hidden' }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 2, paddingTop: 2 }}>
          {CRAYONS.map((c, i) => <Crayon key={c} color={c} chosen={i === color} label={t(`arcade.sketch.color${i}` as 'arcade.sketch.color0')} onPress={() => onColor(i)} />)}
        </ScrollView>
      </View>
    </View>
  );
}
