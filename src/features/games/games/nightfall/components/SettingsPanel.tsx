import { useEffect, useState } from 'react';
import { Dimensions, Platform, View } from 'react-native';

import { knownPhoneClass } from '@/core/gl';
import { formatNumber, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, ListGroup, ListRow, Segmented, Slider, Text, TextField, Toggle } from '@/shared/components';
import { confirmAction } from '@/shared/utils';

import { useNightfallSettings } from '../client/settingsStore.ts';
import type { CrosshairColor, FpsCap, GraphicsSettings, NightfallSettings, QualityPreset, ShadowQuality, TextureQuality } from '../client/settingsModel.ts';
import { CROSSHAIR_COLORS, FPS_CAPS, QUALITY_PRESETS, applyPreset, devicePreset, isServerUrl } from '../client/settingsModel.ts';
import { calibrateGyro, gyroAvailable } from '../client/useGyroAim.ts';

/**
 * Every NIGHTFALL setting: graphics (preset or custom values), controls, gyroscope aim with calibration, sound, gameplay and the
 * game server address. Changes are stored at once (settingsStore) and the running match follows them.
 */
const createStyles = (t: Theme) => ({
  wrap: { gap: t.spacing.lg },
  block: { gap: t.spacing.sm },
  slider: { paddingHorizontal: t.spacing.md, paddingVertical: t.spacing.sm, gap: 4 },
  sliderHead: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, gap: t.spacing.sm },
  pad: { paddingHorizontal: t.spacing.md, paddingVertical: t.spacing.sm, gap: t.spacing.sm },
  row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm, alignItems: 'center' as const },
});

type Section = 'graphics' | 'controls' | 'audio' | 'gameplay' | 'server';

function SliderRow({ label, value, lo, hi, step, text, onChange }: { label: string; value: number; lo: number; hi: number; step: number; text: string; onChange: (v: number) => void }) {
  const styles = useStyles(createStyles);
  const k = (value - lo) / (hi - lo);
  return (
    <View style={styles.slider}>
      <View style={styles.sliderHead}>
        <Text variant="body" style={{ flexShrink: 1 }}>{label}</Text>
        <Text variant="caption" tone="secondary">{text}</Text>
      </View>
      <Slider
        value={Math.min(1, Math.max(0, k))}
        accessibilityLabel={label}
        onChange={(x) => {
          const v = Math.round((lo + x * (hi - lo)) / step) * step;
          onChange(Math.min(hi, Math.max(lo, Number(v.toFixed(3)))));
        }}
      />
    </View>
  );
}

function ToggleRow({ title, value, onChange, disabled }: { title: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <ListRow title={title} chevron={false} disabled={disabled} trailing={<Toggle value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={title} />} />;
}

export function SettingsPanel({ initial = 'graphics', onEditLayout }: { initial?: Section; /** Opens the button arrangement screen. */ onEditLayout?: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const s = useNightfallSettings((st) => st.settings);
  const update = useNightfallSettings((st) => st.update);
  const reset = useNightfallSettings((st) => st.reset);
  const [section, setSection] = useState<Section>(initial);
  const [gyroOk, setGyroOk] = useState<boolean | null>(null);
  const [calib, setCalib] = useState<'idle' | 'busy' | 'ok' | 'fail'>('idle');
  const [url, setUrl] = useState(s.serverUrl);
  useEffect(() => {
    let alive = true;
    void gyroAvailable().then((ok) => alive && setGyroOk(ok));
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => setUrl(s.serverUrl), [s.serverUrl]);

  const g = s.graphics;
  const c = s.controls;
  const gy = c.gyro;
  /** A change to one graphics value makes the preset "custom". */
  const gfx = (patch: Partial<GraphicsSettings>) => update((x) => ({ ...x, graphics: { ...x.graphics, ...patch, preset: 'custom', byPhone: false } }));
  const gfxKeep = (patch: Partial<GraphicsSettings>) => update((x) => ({ ...x, graphics: { ...x.graphics, ...patch } }));
  const ctl = (patch: Partial<NightfallSettings['controls']>) => update((x) => ({ ...x, controls: { ...x.controls, ...patch } }));
  const gyr = (patch: Partial<NightfallSettings['controls']['gyro']>) => update((x) => ({ ...x, controls: { ...x.controls, gyro: { ...x.controls.gyro, ...patch } } }));
  const aud = (patch: Partial<NightfallSettings['audio']>) => update((x) => ({ ...x, audio: { ...x.audio, ...patch } }));
  const play = (patch: Partial<NightfallSettings['gameplay']>) => update((x) => ({ ...x, gameplay: { ...x.gameplay, ...patch } }));
  const mult = (v: number) => t('nightfall.settings.multiplier', { n: formatNumber(Number(v.toFixed(2))) });
  const pct = (v: number) => t('nightfall.stat.percent', { n: Math.round(v * 100) });
  const screen = Dimensions.get('screen');
  const suggested = devicePreset(Platform.OS, screen.width * screen.height * screen.scale * screen.scale, knownPhoneClass() ?? 'middle');

  const calibrate = () => {
    setCalib('busy');
    void calibrateGyro(1500).then((ok) => setCalib(ok ? 'ok' : 'fail'));
  };

  return (
    <View style={styles.wrap}>
      <Segmented
        options={[
          { value: 'graphics', label: t('nightfall.settings.sections.graphics') },
          { value: 'controls', label: t('nightfall.settings.sections.controls') },
          { value: 'audio', label: t('nightfall.settings.sections.audio') },
          { value: 'gameplay', label: t('nightfall.settings.sections.gameplay') },
          { value: 'server', label: t('nightfall.settings.sections.server') },
        ]}
        value={section}
        onChange={setSection}
      />

      {section === 'graphics' ? (
        <View style={styles.block}>
          <ListGroup title={t('nightfall.settings.preset')}>
            <View style={styles.pad}>
              <View style={styles.row}>
                {[...QUALITY_PRESETS, 'custom' as const].map((p: QualityPreset) => (
                  <Button
                    key={p}
                    compact
                    variant={g.preset === p ? 'primary' : 'secondary'}
                    label={t(`nightfall.settings.presets.${p}`)}
                    onPress={() => (p === 'custom' ? gfxKeep({ preset: 'custom', byPhone: false }) : update((x) => ({ ...x, graphics: { ...applyPreset(x.graphics, p), byPhone: false } })))}
                  />
                ))}
              </View>
              <Text variant="caption" tone="secondary">{t('nightfall.settings.deviceHint', { preset: t(`nightfall.settings.presets.${suggested}`) })}</Text>
              <Button compact variant="ghost" label={t('nightfall.settings.useSuggested')} onPress={() => update((x) => ({ ...x, graphics: { ...applyPreset(x.graphics, suggested), byPhone: true } }))} />
            </View>
          </ListGroup>
          <ListGroup>
            <SliderRow label={t('nightfall.settings.brightness')} value={g.brightness} lo={0} hi={1} step={0.05} text={pct(g.brightness)} onChange={(v) => gfxKeep({ brightness: v })} />
            <SliderRow label={t('nightfall.settings.renderScale')} value={g.renderScale} lo={0.3} hi={1} step={0.05} text={pct(g.renderScale)} onChange={(v) => gfx({ renderScale: v })} />
            <View style={styles.pad}>
              <Text variant="body">{t('nightfall.settings.shadows')}</Text>
              <Segmented
                options={(['off', 'low', 'high'] as ShadowQuality[]).map((v) => ({ value: v, label: t(`nightfall.settings.shadowsValue.${v}`) }))}
                value={g.shadows}
                onChange={(v) => gfx({ shadows: v })}
              />
              <Text variant="body">{t('nightfall.settings.textures')}</Text>
              <Segmented
                options={(['low', 'high'] as TextureQuality[]).map((v) => ({ value: v, label: t(`nightfall.settings.texturesValue.${v}`) }))}
                value={g.textures}
                onChange={(v) => gfx({ textures: v })}
              />
            </View>
            <SliderRow label={t('nightfall.settings.particles')} value={g.particles} lo={0} hi={1} step={0.05} text={pct(g.particles)} onChange={(v) => gfx({ particles: v })} />
            <SliderRow label={t('nightfall.settings.dynamicLights')} value={g.dynamicLights} lo={0} hi={8} step={1} text={formatNumber(g.dynamicLights)} onChange={(v) => gfx({ dynamicLights: Math.round(v) })} />
            <SliderRow label={t('nightfall.settings.viewDistance')} value={g.viewDistance} lo={50} hi={160} step={5} text={t('nightfall.stat.meters', { n: Math.round(g.viewDistance) })} onChange={(v) => gfx({ viewDistance: v })} />
            <ToggleRow title={t('nightfall.settings.reflections')} value={g.reflections} onChange={(v) => gfx({ reflections: v })} />
            <ToggleRow title={t('nightfall.settings.postEffects')} value={g.effects} onChange={(v) => gfx({ effects: v })} />
            <ToggleRow title={t('nightfall.settings.antialias')} value={g.antialias} onChange={(v) => gfx({ antialias: v })} />
          </ListGroup>
          <ListGroup title={t('nightfall.settings.fpsCap')}>
            <View style={styles.pad}>
              <Segmented
                options={FPS_CAPS.map((v) => ({ value: String(v), label: v === 0 ? t('nightfall.settings.fpsUnlimited') : t('nightfall.settings.fpsValue', { n: v }) }))}
                value={String(g.fpsCap)}
                onChange={(v) => gfxKeep({ fpsCap: Number(v) as FpsCap })}
              />
            </View>
            <ToggleRow title={t('nightfall.settings.autoQuality')} value={g.autoQuality} onChange={(v) => gfxKeep({ autoQuality: v })} />
            <ToggleRow title={t('nightfall.settings.showFps')} value={g.showFps} onChange={(v) => gfxKeep({ showFps: v })} />
          </ListGroup>
        </View>
      ) : null}

      {section === 'controls' ? (
        <View style={styles.block}>
          {onEditLayout ? (
            <ListGroup>
              <ListRow title={t('nightfall.layout.open')} subtitle={t('nightfall.layout.openHint')} icon="move" onPress={onEditLayout} />
            </ListGroup>
          ) : null}
          <ListGroup title={t('nightfall.settings.sections.controls')}>
            <SliderRow label={t('nightfall.settings.lookSensitivity')} value={c.lookSensitivity} lo={0.2} hi={3} step={0.05} text={mult(c.lookSensitivity)} onChange={(v) => ctl({ lookSensitivity: v })} />
            <SliderRow label={t('nightfall.settings.adsSensitivity')} value={c.adsSensitivity} lo={0.2} hi={1.5} step={0.05} text={mult(c.adsSensitivity)} onChange={(v) => ctl({ adsSensitivity: v })} />
            <ToggleRow title={t('nightfall.settings.invertY')} value={c.invertY} onChange={(v) => ctl({ invertY: v })} />
            <SliderRow label={t('nightfall.settings.buttonScale')} value={c.buttonScale} lo={0.75} hi={1.4} step={0.05} text={mult(c.buttonScale)} onChange={(v) => ctl({ buttonScale: v })} />
            <ToggleRow title={t('nightfall.settings.leftHanded')} value={c.leftHanded} onChange={(v) => ctl({ leftHanded: v })} />
            <ToggleRow title={t('nightfall.settings.holdToAim')} value={c.holdToAim} onChange={(v) => ctl({ holdToAim: v })} />
          </ListGroup>
          <ListGroup title={t('nightfall.settings.sections.gyro')}>
            {gyroOk === false ? (
              <View style={styles.pad}>
                <Text variant="caption" tone="secondary">{t('nightfall.settings.gyroUnavailable')}</Text>
              </View>
            ) : null}
            <ToggleRow title={t('nightfall.settings.gyroEnabled')} value={gy.enabled} disabled={gyroOk === false} onChange={(v) => gyr({ enabled: v })} />
            <SliderRow label={t('nightfall.settings.gyroSensitivity')} value={gy.sensitivity} lo={0.2} hi={3} step={0.05} text={mult(gy.sensitivity)} onChange={(v) => gyr({ sensitivity: v })} />
            <SliderRow label={t('nightfall.settings.gyroAdsSensitivity')} value={gy.adsSensitivity} lo={0.2} hi={2} step={0.05} text={mult(gy.adsSensitivity)} onChange={(v) => gyr({ adsSensitivity: v })} />
            <ToggleRow title={t('nightfall.settings.gyroHorizontal')} value={gy.horizontal} onChange={(v) => gyr({ horizontal: v })} />
            <ToggleRow title={t('nightfall.settings.gyroVertical')} value={gy.vertical} onChange={(v) => gyr({ vertical: v })} />
            <ToggleRow title={t('nightfall.settings.gyroInvertX')} value={gy.invertX} onChange={(v) => gyr({ invertX: v })} />
            <ToggleRow title={t('nightfall.settings.gyroInvertY')} value={gy.invertY} onChange={(v) => gyr({ invertY: v })} />
            <View style={styles.pad}>
              <Text variant="caption" tone="secondary">{t('nightfall.settings.calibrateHint')}</Text>
              <View style={styles.row}>
                <Button compact variant="secondary" icon="locate" label={t('nightfall.settings.calibrate')} disabled={gyroOk === false || calib === 'busy'} loading={calib === 'busy'} onPress={calibrate} />
                {calib === 'busy' ? <Text variant="caption" tone="secondary">{t('nightfall.settings.calibrating')}</Text> : null}
                {calib === 'ok' ? <Text variant="caption" tone="success">{t('nightfall.settings.calibrated')}</Text> : null}
                {calib === 'fail' ? <Text variant="caption" tone="danger">{t('nightfall.settings.calibrateFailed')}</Text> : null}
              </View>
            </View>
          </ListGroup>
        </View>
      ) : null}

      {section === 'audio' ? (
        <ListGroup title={t('nightfall.settings.sections.audio')}>
          <SliderRow label={t('nightfall.settings.master')} value={s.audio.master} lo={0} hi={1} step={0.05} text={pct(s.audio.master)} onChange={(v) => aud({ master: v })} />
          <SliderRow label={t('nightfall.settings.effects')} value={s.audio.effects} lo={0} hi={1} step={0.05} text={pct(s.audio.effects)} onChange={(v) => aud({ effects: v })} />
          <SliderRow label={t('nightfall.settings.ambience')} value={s.audio.ambience} lo={0} hi={1} step={0.05} text={pct(s.audio.ambience)} onChange={(v) => aud({ ambience: v })} />
          <SliderRow label={t('nightfall.settings.ui')} value={s.audio.ui} lo={0} hi={1} step={0.05} text={pct(s.audio.ui)} onChange={(v) => aud({ ui: v })} />
          <SliderRow label={t('nightfall.settings.music')} value={s.audio.music} lo={0} hi={1} step={0.05} text={pct(s.audio.music)} onChange={(v) => aud({ music: v })} />
        </ListGroup>
      ) : null}

      {section === 'gameplay' ? (
        <ListGroup title={t('nightfall.settings.sections.gameplay')}>
          <SliderRow label={t('nightfall.settings.fov')} value={s.gameplay.fov} lo={60} hi={100} step={1} text={t('nightfall.settings.degrees', { n: Math.round(s.gameplay.fov) })} onChange={(v) => play({ fov: v })} />
          <View style={styles.pad}>
            <Text variant="body">{t('nightfall.settings.crosshairColor')}</Text>
            <View style={styles.row}>
              {CROSSHAIR_COLORS.map((col: CrosshairColor) => (
                <Button key={col} compact variant={s.gameplay.crosshairColor === col ? 'primary' : 'secondary'} label={t(`nightfall.settings.crosshairColors.${col}`)} onPress={() => play({ crosshairColor: col })} />
              ))}
            </View>
          </View>
          <SliderRow label={t('nightfall.settings.crosshairSize')} value={s.gameplay.crosshairSize} lo={0.5} hi={2} step={0.05} text={mult(s.gameplay.crosshairSize)} onChange={(v) => play({ crosshairSize: v })} />
          <ToggleRow title={t('nightfall.settings.showMinimap')} value={s.gameplay.showMinimap} onChange={(v) => play({ showMinimap: v })} />
          {Platform.OS !== 'web' ? <ToggleRow title={t('nightfall.settings.haptics')} value={s.gameplay.haptics} onChange={(v) => play({ haptics: v })} /> : null}
        </ListGroup>
      ) : null}

      {section === 'server' ? (
        <View style={styles.block}>
          <TextField
            label={t('nightfall.settings.serverUrl')}
            value={url}
            onChangeText={setUrl}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            helper={t('nightfall.settings.serverHelper')}
            error={url.trim() && !isServerUrl(url) ? t('nightfall.settings.serverInvalid') : null}
          />
          <Button label={t('nightfall.settings.save')} disabled={!isServerUrl(url) || url.trim() === s.serverUrl} onPress={() => update((x) => ({ ...x, serverUrl: url.trim() }))} />
        </View>
      ) : null}

      <Button
        variant="ghost"
        icon="refresh"
        label={t('nightfall.settings.reset')}
        onPress={() =>
          confirmAction({
            title: t('nightfall.settings.resetTitle'),
            message: t('nightfall.settings.reset'),
            confirmLabel: t('nightfall.settings.resetConfirm'),
            cancelLabel: t('nightfall.menu.cancel'),
            destructive: true,
            onConfirm: reset,
          })
        }
      />
    </View>
  );
}
