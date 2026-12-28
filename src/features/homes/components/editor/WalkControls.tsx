import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLanguage, useT } from '@/core/i18n';
import { Joystick } from '@/features/world';
import { hudLayout } from '@/shared/venue/hudLayout';
import { BigButton, PadBar, PadButton } from '@/shared/venue/Pad';

import type { Reach } from '../../engine/live';
import { actName } from '../../names';
import type { Eyes } from '../../rendering/walkCamera';

export interface WalkHud {
  near: Reach | null;
  seat: { id: string; lie: boolean } | null;
  sitting: boolean;
}

/** Walking through the plan without leaving the editor: the buttons of the rooms (RULES.md C.9), without people and chat. */
export function WalkControls({ hud, onStick, onEyes, onSeat, onUse, onClose }: { hud: WalkHud; onStick: (x: number, y: number) => void; onEyes: (e: Eyes) => void; onSeat: (id: string | null) => void; onUse: (id: string, on: boolean) => void; onClose: () => void }) {
  const t = useT();
  useLanguage();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const l = hudLayout(width, height, insets);
  const [eyes, setEyes] = useState<Eyes>('behind');
  // there is no chat bar here: the stick and the button go down to its place
  const drop = l.wide ? 0 : l.steps.bottom - l.bar.bottom;
  const right = insets.right + 12;
  const { near } = hud;
  const seat = hud.sitting || hud.seat !== null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View style={{ position: 'absolute', top: l.top, left: l.left }}><PadButton icon="door" label={t('homes.walk.back')} onPress={onClose} /></View>
      <View style={{ position: 'absolute', top: l.top, right }}>
        <PadButton
          icon={eyes === 'own' ? 'profile' : 'eye'}
          label={eyes === 'own' ? t('homes.visit.behind') : t('homes.visit.ownEyes')}
          onPress={() => {
            const next = eyes === 'own' ? 'behind' : 'own';
            setEyes(next);
            onEyes(next);
          }}
        />
      </View>
      <View style={{ position: 'absolute', left: l.stick.left, bottom: l.stick.bottom - drop }} pointerEvents="box-none"><Joystick onChange={onStick} /></View>
      {near ? (
        <View style={{ position: 'absolute', right, bottom: seat ? l.steps.bottom - drop + 95 : l.steps.bottom - drop, width: l.steps.width, alignItems: 'flex-end' }} pointerEvents="box-none">
          <PadBar step={{ icon: near.act === 'light' ? 'bulb' : 'power', label: actName(near.act, !near.on), onPress: () => onUse(near.id, !near.on) }} />
        </View>
      ) : null}
      {seat ? (
        <View style={{ position: 'absolute', right, bottom: l.steps.bottom - drop }}>
          <BigButton
            step={{
              key: 'seat', icon: hud.sitting ? 'rise' : hud.seat?.lie ? 'bed' : 'sit',
              label: hud.sitting ? t('homes.walk.stand') : hud.seat?.lie ? t('homes.walk.lie') : t('homes.walk.sit'), onPress: () => onSeat(hud.sitting ? null : hud.seat!.id),
            }}
          />
        </View>
      ) : null}
    </View>
  );
}
