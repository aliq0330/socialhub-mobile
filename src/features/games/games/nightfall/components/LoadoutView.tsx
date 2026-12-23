import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import * as THREE from 'three';

import { assertWebGL2, withWebGL2Context } from '@/core/gl';
import { formatNumber, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Segmented, Text } from '@/shared/components';

import { useNightfallSettings } from '../client/settingsStore.ts';
import type { Team } from '../engine/map.ts';
import type { BuyItem, WeaponId } from '../engine/weapons.ts';
import { PRIMARY_IDS, SECONDARY_IDS, WEAPONS, canTeamBuy, isWeaponId } from '../engine/weapons.ts';
import { createWeaponPreview, type WeaponPreview } from '../render/preview.ts';
import { itemLabel, priceOf } from './BuyMenu.tsx';

/**
 * Loadout: pick the primary weapon, pistol and gear bought with one tap at the start of a round, per side. The selected weapon turns
 * in a 3D preview with its real numbers next to it (damage, rate of fire, magazine, mobility, range, armour penetration, price).
 */
const createStyles = (t: Theme) => ({
  wrap: { flex: 1, gap: t.spacing.md },
  top: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.md },
  preview: { flexGrow: 1, flexBasis: 260, minHeight: 190, borderRadius: t.radius.lg, overflow: 'hidden' as const, backgroundColor: t.colors.surfaceSecondary },
  stats: { flexGrow: 1, flexBasis: 240, gap: 6 },
  statRow: { gap: 2 },
  bar: { height: 6, borderRadius: 3, backgroundColor: t.colors.border, overflow: 'hidden' as const },
  fill: { height: 6, borderRadius: 3, backgroundColor: t.colors.primary },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  chip: { paddingHorizontal: t.spacing.md, paddingVertical: t.spacing.sm, borderRadius: t.radius.pill, backgroundColor: t.colors.surfaceSecondary, borderWidth: 1, borderColor: 'transparent' },
  chipOn: { borderColor: t.colors.primary, backgroundColor: t.colors.primarySoft },
  chipOff: { opacity: 0.4 },
});

function Preview3D({ weapon }: { weapon: WeaponId }) {
  const view = useRef<WeaponPreview | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    view.current?.setWeapon(weapon);
  }, [weapon]);
  useEffect(() => () => stop.current?.(), []);
  const weaponRef = useRef(weapon);
  weaponRef.current = weapon;
  const onContextCreate = useCallback((gl: ExpoWebGLRenderingContext) => {
    let alive = true;
    let raf = 0;
    try {
      const canvas = ((gl as unknown as { canvas?: HTMLCanvasElement }).canvas ?? {
        width: gl.drawingBufferWidth,
        height: gl.drawingBufferHeight,
        style: {},
        addEventListener: () => {},
        removeEventListener: () => {},
        clientHeight: gl.drawingBufferHeight,
      }) as HTMLCanvasElement;
      assertWebGL2(gl);
      const renderer = withWebGL2Context(gl, () => new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: true }));
      renderer.setPixelRatio(1);
      const v = createWeaponPreview(renderer, gl.drawingBufferWidth, gl.drawingBufferHeight);
      view.current = v;
      v.setWeapon(weaponRef.current);
      let last = 0;
      let w = gl.drawingBufferWidth;
      let h = gl.drawingBufferHeight;
      const frame = (now: number) => {
        if (!alive) return;
        raf = requestAnimationFrame(frame);
        const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
        last = now;
        if (gl.drawingBufferWidth !== w || gl.drawingBufferHeight !== h) {
          w = gl.drawingBufferWidth;
          h = gl.drawingBufferHeight;
          v.resize(w, h);
        }
        v.render(dt);
        gl.endFrameEXP();
      };
      raf = requestAnimationFrame(frame);
      stop.current = () => {
        alive = false;
        cancelAnimationFrame(raf);
        v.dispose();
        view.current = null;
      };
    } catch {
      setFailed(true);
    }
  }, []);
  if (failed) return null;
  return <GLView style={{ flex: 1 }} onContextCreate={onContextCreate} msaaSamples={2} />;
}

export function WeaponStats({ id }: { id: WeaponId }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const d = WEAPONS[id];
  const rows: { label: string; value: string; k: number }[] = [
    { label: t('nightfall.stat.damage'), value: formatNumber(d.damage * d.pellets), k: Math.min(1, (d.damage * d.pellets) / 160) },
    { label: t('nightfall.stat.fireRate'), value: t('nightfall.stat.rpm', { n: Math.round(60 / d.interval) }), k: Math.min(1, 60 / d.interval / 900) },
    { label: t('nightfall.stat.magazine'), value: id === 'knife' ? '-' : `${formatNumber(d.mag)} / ${formatNumber(d.reserve)}`, k: Math.min(1, d.mag / 35) },
    { label: t('nightfall.stat.mobility'), value: t('nightfall.stat.percent', { n: Math.round(d.speed * 100) }), k: d.speed },
    { label: t('nightfall.stat.range'), value: t('nightfall.stat.meters', { n: Math.round(d.range) }), k: Math.min(1, d.range / 150) },
    { label: t('nightfall.stat.armorPen'), value: t('nightfall.stat.percent', { n: Math.round(d.armorPen * 100) }), k: d.armorPen },
    { label: t('nightfall.stat.killReward'), value: t('nightfall.buy.price', { amount: formatNumber(d.killReward) }), k: Math.min(1, d.killReward / 1500) },
    { label: t('nightfall.stat.price'), value: t('nightfall.buy.price', { amount: formatNumber(d.price) }), k: Math.min(1, d.price / 5000) },
  ];
  return (
    <View style={styles.stats}>
      <Text variant="title">{t(`nightfall.weapons.${id}`)}</Text>
      <Text variant="caption" tone="secondary">{t(`nightfall.weaponInfo.${id}`)}</Text>
      {rows.map((r) => (
        <View key={r.label} style={styles.statRow}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text variant="caption" tone="secondary">{r.label}</Text>
            <Text variant="caption">{r.value}</Text>
          </View>
          <View style={styles.bar}>
            <View style={[styles.fill, { width: `${Math.round(Math.max(0.03, r.k) * 100)}%` }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const GEAR: BuyItem[] = ['kevlar', 'kevlar_helmet', 'kit', 'he', 'smoke'];

export function LoadoutView() {
  const t = useT();
  const styles = useStyles(createStyles);
  const loadouts = useNightfallSettings((s) => s.loadouts);
  const setLoadout = useNightfallSettings((s) => s.setLoadout);
  const [team, setTeam] = useState<Team>('attackers');
  const items = loadouts[team];
  const primary = items.find((i): i is WeaponId => isWeaponId(i) && PRIMARY_IDS.includes(i)) ?? null;
  const secondary = items.find((i): i is WeaponId => isWeaponId(i) && SECONDARY_IDS.includes(i)) ?? null;
  const [shown, setShown] = useState<WeaponId>(primary ?? secondary ?? 'viper');

  const toggle = (item: BuyItem) => {
    let next = [...items];
    if (isWeaponId(item)) {
      const group = PRIMARY_IDS.includes(item) ? PRIMARY_IDS : SECONDARY_IDS;
      const had = next.includes(item);
      next = next.filter((i) => !(isWeaponId(i) && group.includes(i)));
      if (!had) next.unshift(item);
      setShown(item);
    } else if (next.includes(item)) next = next.filter((i) => i !== item);
    else {
      // A vest alone and a vest with helmet replace each other.
      if (item === 'kevlar') next = next.filter((i) => i !== 'kevlar_helmet');
      if (item === 'kevlar_helmet') next = next.filter((i) => i !== 'kevlar');
      next.push(item);
    }
    setLoadout(team, next);
  };
  const total = items.reduce((sum, i) => sum + priceOf(i), 0);
  const chip = (item: BuyItem) => {
    const allowed = canTeamBuy(team, item);
    const on = items.includes(item);
    return (
      <Pressable
        key={item}
        accessibilityRole="button"
        accessibilityState={{ selected: on, disabled: !allowed }}
        onPress={() => (allowed ? toggle(item) : isWeaponId(item) && setShown(item))}
        style={[styles.chip, on && styles.chipOn, !allowed && styles.chipOff]}
      >
        <Text variant="caption">{`${itemLabel(t, item)} · ${t('nightfall.buy.price', { amount: formatNumber(priceOf(item)) })}`}</Text>
      </Pressable>
    );
  };
  return (
    <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 24 }}>
      <Text variant="caption" tone="secondary">{t('nightfall.loadout.hint')}</Text>
      <Segmented
        options={[
          { value: 'attackers', label: t('nightfall.loadout.attackers') },
          { value: 'defenders', label: t('nightfall.loadout.defenders') },
        ]}
        value={team}
        onChange={(v) => setTeam(v as Team)}
      />
      <View style={styles.top}>
        <View style={styles.preview} accessibilityLabel={t('nightfall.loadout.preview', { weapon: t(`nightfall.weapons.${shown}`) })}>
          <Preview3D weapon={shown} />
        </View>
        <WeaponStats id={shown} />
      </View>
      <Text variant="bodyStrong">{t('nightfall.loadout.primary')}</Text>
      <View style={styles.chips}>{PRIMARY_IDS.map(chip)}</View>
      <Text variant="bodyStrong">{t('nightfall.loadout.secondary')}</Text>
      <View style={styles.chips}>{SECONDARY_IDS.map(chip)}</View>
      <Text variant="bodyStrong">{t('nightfall.buy.sections.gear')}</Text>
      <View style={styles.chips}>{GEAR.map(chip)}</View>
      <Text variant="caption" tone="secondary">
        {t('nightfall.loadout.quickBuyHint', { items: items.length ? `${items.map((i) => itemLabel(t, i)).join(', ')} (${t('nightfall.buy.price', { amount: formatNumber(total) })})` : t('nightfall.loadout.nothing') })}
      </Text>
    </ScrollView>
  );
}
