import { Pressable, View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Chip, Icon, Text } from '@/shared/components';

import type { ColorOption, Option } from '../domain/types';
import { useT } from '@/core/i18n';
import { catalogLabel } from '../domain/catalogText';

const createStyles = (t: Theme) => ({
  group: { gap: t.spacing.sm },
  wrap: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  swatch: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  ring: { borderWidth: 3, borderColor: t.colors.primary },
  scaleRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md },
  scaleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: t.colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  scaleTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: t.colors.surfaceSecondary, overflow: 'hidden' as const },
  scaleFill: { height: 8, backgroundColor: t.colors.primary },
});

/** Black or white, whichever reads on a data-driven swatch colour (these hexes come from the catalogue, not the theme). */
function readableOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#000000';
  const n = parseInt(m[1] ?? '000000', 16);
  const luminance = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return luminance > 0.6 ? '#000000' : '#FFFFFF';
}

export function Group({ label, children }: { label: string; children: React.ReactNode }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.group}>
      <Text variant="captionStrong" tone="secondary" accessibilityRole="header">
        {label}
      </Text>
      {children}
    </View>
  );
}

/** A wrapping row of text options (face shape, hair style, …). */
export function OptionChips({ options, value, onChange }: { options: readonly Option[]; value: string; onChange: (id: string) => void }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.wrap}>
      {options.map((o) => (
        <Chip key={o.id} label={catalogLabel(o.label)} selected={o.id === value} onPress={() => onChange(o.id)} />
      ))}
    </View>
  );
}

/** Round colour swatches. The selected one gets a ring and the label is read aloud (colour is never the only cue). */
export function Swatches({ colors, value, onChange }: { colors: readonly ColorOption[]; value: string; onChange: (id: string) => void }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.wrap}>
      {colors.map((c) => {
        const selected = c.id === value;
        return (
          <Pressable
            key={c.id}
            accessibilityRole="button"
            accessibilityLabel={catalogLabel(c.label)}
            accessibilityState={{ selected }}
            hitSlop={4}
            onPress={() => onChange(c.id)}
            style={[styles.swatch, { backgroundColor: c.hex }, selected ? styles.ring : null]}
          >
            {selected ? <Icon name="checkmark" size={18} color={readableOn(c.hex)} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Plus/minus control for a proportion. Buttons (not a drag slider) so it works with screen readers. */
export function ScaleControl({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  const t = useT();
  const styles = useStyles(createStyles);
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v * 100) / 100));
  const fraction = (value - min) / (max - min);
  return (
    <Group label={`${label} · ${Math.round(value * 100)}%`}>
      <View style={styles.scaleRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('avatar.scaleControl.decrease', { label })}
          disabled={value <= min}
          onPress={() => onChange(clamp(value - step * 2))}
          style={[styles.scaleBtn, value <= min ? { opacity: 0.4 } : null]}
        >
          <Icon name="remove" size={20} />
        </Pressable>
        <View style={styles.scaleTrack} accessibilityRole="progressbar" accessibilityLabel={t('avatar.controls.percentLabel', { label, percent: Math.round(value * 100) })}>
          <View style={[styles.scaleFill, { width: `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%` }]} />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('avatar.scaleControl.increase', { label })}
          disabled={value >= max}
          onPress={() => onChange(clamp(value + step * 2))}
          style={[styles.scaleBtn, value >= max ? { opacity: 0.4 } : null]}
        >
          <Icon name="add" size={20} />
        </Pressable>
      </View>
    </Group>
  );
}
