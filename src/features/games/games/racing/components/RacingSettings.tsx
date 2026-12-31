import { useMemo } from 'react';

import { useT, useTDynamic } from '@/core/i18n';

import { RESOLUTIONS } from '../../../kit/options';
import { SettingsScreen } from '../../../kit/settings/SettingsScreen';
import type { SettingRow, SettingTabs } from '../../../kit/settings/tabs';
import { STEERINGS, STEER_SENSITIVITY, type SteerSensitivity } from '../engine/input';
import { QUALITY_CHOICES } from '../engine/quality';
import { CAMERA_MODES } from '../rendering/chaseCamera';
import { DEFAULT_RACING_PREFS, type RacingPrefs } from '../store';

const SENSITIVITIES = Object.keys(STEER_SENSITIVITY) as SteerSensitivity[];

/** What the settings page shows; car, circuit and laps are chosen before a race and stay when it is reset. */
const { sound, music, haptics, picture, resolution, fps, showFps, landscape, steering, sensitivity, autoGas, camera } = DEFAULT_RACING_PREFS;
const FIRST: Partial<RacingPrefs> = { sound, music, haptics, picture, resolution, fps, showFps, landscape, steering, sensitivity, autoGas, camera };

interface Props {
  visible: boolean;
  onClose(): void;
  prefs: RacingPrefs;
  onChange(patch: Partial<RacingPrefs>): void;
  /** Over a race: a view, never a window (a phone on its side). */
  inline: boolean;
  /** The race of a room can be given up from here. */
  onGiveUp?: () => void;
}

/** The settings of Racing on the screen every game has (`kit/settings/`). Everything counts at once, also in the middle of a race. */
export function RacingSettings({ visible, onClose, prefs, onChange, inline, onGiveUp }: Props) {
  const t = useT();
  const td = useTDynamic();
  const tabs = useMemo<SettingTabs>(() => {
    const pick = <K extends keyof RacingPrefs>(key: K, title: string, values: readonly RacingPrefs[K][], label: (v: RacingPrefs[K]) => string, hint?: string): SettingRow =>
      ({ key, kind: 'pick', title, hint, value: String(prefs[key]), options: values.map((v) => ({ value: String(v), label: label(v) })), onChange: (v) => onChange({ [key]: values.find((x) => String(x) === v) }) });
    return {
      sound: [
        { key: 'music', kind: 'level', title: t('arcade.kit.music'), value: prefs.music, onChange: (music) => onChange({ music }) },
        { key: 'sound', kind: 'level', title: t('arcade.kit.effects'), value: prefs.sound, onChange: (sound) => onChange({ sound }) },
        { key: 'haptics', kind: 'toggle', title: t('arcade.kit.haptics'), value: prefs.haptics, onChange: (haptics) => onChange({ haptics }) },
      ],
      picture: [
        pick('picture', t('arcade.kit.quality'), QUALITY_CHOICES, (v) => t(`arcade.kit.quality_${v}`), t('arcade.kit.qualityHint')),
        pick('resolution', t('arcade.kit.resolution'), RESOLUTIONS, (v) => (v === 'auto' ? t('arcade.kit.quality_auto') : t('arcade.kit.percent', { value: v })), t('arcade.kit.resolutionHint')),
        pick('fps', t('arcade.kit.fps'), ['30', '60'], (v) => t('arcade.kit.fpsValue', { value: v })),
        { key: 'showFps', kind: 'toggle', title: t('arcade.kit.showFps'), value: prefs.showFps, onChange: (showFps) => onChange({ showFps }) },
        pick('landscape', t('arcade.kit.hold'), [true, false], (v) => t(v ? 'arcade.kit.hold_wide' : 'arcade.kit.hold_upright')),
      ],
      game: [
        pick('steering', t('games.racing.drive.steering'), STEERINGS, (v) => t(`games.racing.drive.steer_${v}`), t(`games.racing.drive.steerNote_${prefs.steering}`)),
        pick('sensitivity', t('games.racing.pause.sensitivity'), SENSITIVITIES, (v) => td(`games.racing.pause.sensitivityLevels.${v}`)),
        { key: 'autoGas', kind: 'toggle', title: t('games.racing.drive.autoGas'), hint: t('games.racing.drive.autoGasNote'), value: prefs.autoGas, onChange: (autoGas) => onChange({ autoGas }) },
        pick('camera', t('games.racing.camera.label'), CAMERA_MODES, (v) => t(`games.racing.camera.${v}`)),
        ...(onGiveUp ? [{ key: 'giveUp', kind: 'act', title: t('games.racingRoom.race.giveUp'), label: t('games.racingRoom.race.giveUp'), icon: 'flag-outline', onPress: onGiveUp } satisfies SettingRow] : []),
      ],
    };
  }, [t, td, prefs, onChange, onGiveUp]);
  return <SettingsScreen visible={visible} inline={inline} tabs={tabs} onClose={onClose} onReset={() => onChange(FIRST)} />;
}
