import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useTheme, withAlpha } from '@/core/theme';
import { Icon, Slider, Text } from '@/shared/components';

import { clock, isVoice, nextRate } from '../../domain/files';
import { useVoicePlayer } from '../../hooks/useVoicePlayer';
import type { Attachment } from '../../types';

const STEP = 10;

/** A voice message or a sound over the whole screen: play and pause, a line to drag along, ten seconds back or on, and the speed. */
export function SoundStage({ url, file }: { url: string; file: Attachment }) {
  const t = useT();
  const { colors } = useTheme();
  const sound = useVoicePlayer(url, file.durationMs);
  const [rate, setRate] = useState(1);
  /** While a finger drags the line it shows the finger's place, and the sound follows a moment later. */
  const [held, setHeld] = useState<number | null>(null);
  const later = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (later.current) clearTimeout(later.current); }, []);
  const drag = (share: number) => {
    if (!sound.started) return;
    setHeld(share);
    if (later.current) clearTimeout(later.current);
    later.current = setTimeout(() => {
      sound.seek(share * sound.total);
      later.current = setTimeout(() => setHeld(null), 250);
    }, 120);
  };
  const share = held ?? (sound.total > 0 ? Math.min(1, sound.at / sound.total) : 0);
  const voice = isVoice(file);
  const dim = { color: withAlpha(colors.onPhoto, 0.72), fontVariant: ['tabular-nums' as const] };
  const jump = (label: string, text: string, by: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!sound.started} onPress={() => sound.seek(sound.at + by)} hitSlop={6} style={({ pressed }) => ({ width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', opacity: !sound.started ? 0.4 : pressed ? 0.6 : 1, backgroundColor: withAlpha(colors.onPhoto, 0.14) })}>
      <Text variant="bodyStrong" style={{ color: colors.onPhoto }}>{text}</Text>
    </Pressable>
  );
  return (
    <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 28, gap: 26 }}>
      <View style={{ alignItems: 'center', gap: 14 }}>
        <View style={{ width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(colors.onPhotoAccent, sound.playing ? 0.3 : 0.16) }}>
          <Icon name={voice ? 'mic' : 'headset'} size={46} color={colors.onPhotoAccent} />
        </View>
        <Text variant="heading" numberOfLines={2} style={{ color: colors.onPhoto, textAlign: 'center' }}>{voice ? t('messages.room.voiceMessage') : file.name}</Text>
      </View>
      <View>
        <Slider value={share} onChange={drag} accessibilityLabel={t('messages.files.position')} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text variant="caption" style={dim}>{clock(held === null ? sound.at : held * sound.total)}</Text>
          <Text variant="caption" style={dim}>{clock(sound.total)}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 26 }}>
        {jump(t('messages.files.back', { seconds: STEP }), `−${STEP}`, -STEP)}
        <Pressable accessibilityRole="button" accessibilityLabel={sound.playing ? t('messages.attach.pause') : t('messages.attach.play')} onPress={sound.toggle} style={({ pressed }) => ({ width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.onPhotoAccent, transform: [{ scale: pressed ? 0.94 : 1 }] })}>
          {sound.waiting ? <ActivityIndicator color={colors.photoStage} /> : <Icon name={sound.playing ? 'pause' : 'play'} size={34} color={colors.photoStage} filled />}
        </Pressable>
        {jump(t('messages.files.forward', { seconds: STEP }), `+${STEP}`, STEP)}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('messages.files.speed', { rate: formatNumber(rate) })}
        disabled={!sound.started}
        onPress={() => {
          const next = nextRate(rate);
          setRate(next);
          sound.setRate(next);
        }}
        style={{ alignSelf: 'center', minWidth: 72, height: 44, borderRadius: 22, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', opacity: sound.started ? 1 : 0.4, backgroundColor: withAlpha(colors.onPhoto, 0.14) }}
      >
        <Text variant="bodyStrong" style={{ color: colors.onPhoto }}>{t('messages.files.rate', { rate: formatNumber(rate) })}</Text>
      </Pressable>
    </View>
  );
}
