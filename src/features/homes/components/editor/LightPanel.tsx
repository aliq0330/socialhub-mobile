import { memo } from 'react';
import { View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { Button, Segmented, Slider, Toggle } from '@/shared/components';

import type { EditorController } from '../../editor/controller';
import type { EditorState } from '../../editor/editorState';
import { PIECES } from '../../engine/catalog';
import { MOODS, type Mood } from '../../engine/sun';
import type { HomeDoc, Sky } from '../../engine/types';
import { panelStyles } from './panelStyles';
import { Caption, Line, Tile, TileRow } from './ui';

const clock = (h: number): string => `${formatNumber(Math.floor(h), { minimumIntegerDigits: 2 })}:${formatNumber(Math.floor((h % 1) * 60), { minimumIntegerDigits: 2 })}`;
const ICONS = { morning: 'partly-sunny-outline', noon: 'sun', golden: 'sunny-outline', sunset: 'cloudy-night-outline', night: 'moon' } as const;

/** The hour of the day, the sky, and all lamps at once. */
function LightPanelBase({ hands, state, doc }: { hands: EditorController; state: EditorState; doc: HomeDoc }) {
  const t = useT();
  const { hour, sky, north } = doc.env;
  const env = (change: Partial<HomeDoc['env']>, tag: string | null = null) => hands.apply((d) => ({ ...d, env: { ...d.env, ...change } }), tag);
  const names: Record<Mood, string> = { morning: t('homes.light.morning'), noon: t('homes.light.noon'), golden: t('homes.light.golden'), sunset: t('homes.light.sunset'), night: t('homes.light.night') };
  const now = new Date();
  const shown = hour < 0 ? now.getHours() + now.getMinutes() / 60 : hour;
  const lamps = (on: boolean) => hands.apply((d) => ({ ...d, items: d.items.map((i) => (PIECES[i.k]!.act === 'light' && (state.whole || i.l === state.level) ? { ...i, on } : i)) }));
  return (
    <View style={panelStyles.stack}>
      <TileRow>
        {(Object.keys(MOODS) as Mood[]).map((m) => (
          <Tile key={m} label={names[m]} icon={ICONS[m]} on={Math.abs(hour - MOODS[m]) < 0.05} onPress={() => env({ hour: MOODS[m] })} />
        ))}
      </TileRow>
      <Caption>{t('homes.light.hour', { time: clock(shown) })}</Caption>
      <View style={panelStyles.inset}>
        <Slider value={shown / 24} onChange={(v) => env({ hour: Math.min(23.95, Math.round(v * 240) / 10) }, 'hour')} accessibilityLabel={t('homes.light.hour', { time: clock(shown) })} />
      </View>
      <Line label={t('homes.light.real')}>
        <Toggle value={hour < 0} onValueChange={(v) => env({ hour: v ? -1 : Math.round(shown * 10) / 10 })} accessibilityLabel={t('homes.light.real')} />
      </Line>
      <View style={panelStyles.inset}>
        <Segmented<Sky>
          value={sky}
          onChange={(v) => env({ sky: v })}
          accessibilityLabel={t('homes.light.sky')}
          options={[
            { value: 'clear', label: t('homes.light.clear') },
            { value: 'soft', label: t('homes.light.soft') },
            { value: 'overcast', label: t('homes.light.overcast') },
          ]}
        />
      </View>
      <Caption>{t('homes.light.north')}</Caption>
      <View style={panelStyles.inset}>
        <Slider centered value={(((north + 540) % 360) - 180) / 180} onChange={(v) => env({ north: Math.round((v * 180) / 5) * 5 }, 'north')} accessibilityLabel={t('homes.light.north')} />
      </View>
      <View style={panelStyles.buttons}>
        <Button compact flex variant="secondary" icon="bulb" label={t('homes.light.lampsOn')} onPress={() => lamps(true)} />
        <Button compact flex variant="outline" icon="power" label={t('homes.light.lampsOff')} onPress={() => lamps(false)} />
      </View>
    </View>
  );
}
export const LightPanel = memo(LightPanelBase);
